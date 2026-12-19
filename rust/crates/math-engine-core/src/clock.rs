//! Clock arithmetic preserves the difference between a twelve-hour face
//! and a known time of day. Only the latter can be converted to 24-hour time.
use crate::{MathError, Rational, Value, Writing};
use num_traits::ToPrimitive;
use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Style {
    Face,
    Day,
    Military,
}
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Clock {
    minutes: i64,
    style: Style,
}

fn bad() -> MathError {
    MathError::DomainError("Expected a valid clock time and a whole number of minutes.".into())
}
fn whole(v: &Value) -> Result<i64, MathError> {
    v.as_rational()
        .filter(|q| q.is_integer())
        .and_then(|q| q.numer().to_i64())
        .ok_or_else(bad)
}
impl Clock {
    fn read(raw: &str, full: bool) -> Option<Self> {
        let plain = raw.trim().to_ascii_lowercase();
        // Punctuation belongs to the suffix. Never turn "1.4:5 5" into 14:55.
        let i = plain.find(['a', 'p']).unwrap_or(plain.len());
        let core = plain[..i].trim_end();
        let suffix = plain[i..].replace(' ', "");
        let half = match suffix.as_str() {
            "am" | "am." | "a.m" | "a.m." => Some(0),
            "pm" | "pm." | "p.m" | "p.m." => Some(12),
            "" => None,
            _ => return None,
        };
        let (h, m) = if let Some(pair) = core.split_once(':') {
            pair
        } else if half.is_some() {
            (core, "00")
        } else {
            return None;
        };
        if h.is_empty()
            || h.len() > 2
            || m.len() != 2
            || !h.bytes().chain(m.bytes()).all(|b| b.is_ascii_digit())
        {
            return None;
        }
        let hour = h.parse::<i64>().ok()?;
        let minute = m.parse::<i64>().ok()?;
        if minute > 59 || hour > 23 {
            return None;
        }
        let (hr, style) = if let Some(half) = half {
            if !(1..=12).contains(&hour) {
                return None;
            }
            (hour % 12 + half, Style::Day)
        } else if full || hour > 12 || h.starts_with('0') {
            (hour, Style::Military)
        } else {
            (hour % 12, Style::Face)
        };
        let total = 60 * hr + minute;
        crate::certified!(
            crate::school::measure::check_clock_hm(
                hr as u32,
                minute as u32,
                style != Style::Face,
                total as u32,
            ),
            "clock reading failed proved check"
        );
        Some(Self {
            minutes: total,
            style,
        })
    }
    pub fn new(args: &[Value]) -> Result<Self, MathError> {
        match args {
            [Value::Written(Writing::Time { clock })] => Ok(*clock),
            [Value::Text(s)] => Self::read(s, false).ok_or_else(bad),
            [Value::Text(s), style] if style.to_string() == "24" => {
                Self::read(s, true).ok_or_else(bad)
            }
            [h, ..] => {
                let h = whole(h)?;
                let m = args.get(1).map(whole).transpose()?.unwrap_or(0);
                let suffix = args.get(2).map(ToString::to_string).unwrap_or_default();
                Self::read(&format!("{h}:{m:02}{suffix}"), false).ok_or_else(bad)
            }
            _ => Err(bad()),
        }
    }
    fn hour(self) -> i64 {
        let h = self.minutes / 60;
        if self.style == Style::Military {
            h
        } else {
            (h + 11) % 12 + 1
        }
    }
    fn half(self) -> &'static str {
        if self.minutes < 720 {
            "a.m."
        } else {
            "p.m."
        }
    }
    pub fn field(self, name: &str) -> Option<Value> {
        let n = match name {
            "hour" => self.hour(),
            "minute" => self.minutes % 60,
            "half" if self.style == Style::Day => return Some(Value::Text(self.half().into())),
            _ => return None,
        };
        Some(Value::Rational(Rational::from_i64(n)))
    }
    pub fn matches(self, text: &str) -> bool {
        Self::read(text, self.style == Style::Military).is_some_and(|c| {
            c.minutes == self.minutes && (c.style == Style::Face) == (self.style == Style::Face)
        })
    }
    pub fn apply(mut self, method: &str, args: &[Value]) -> Result<Value, MathError> {
        let cycle = if self.style == Style::Face { 720 } else { 1440 };
        match (method, args) {
            ("add" | "sub", [_] | [_, _]) => {
                let amount = match args {
                    [Value::Written(w @ Writing::Amount { .. })] => w.clone(),
                    [v] => Writing::new("Amount", &[v.clone(), Value::Text("min".into())])?,
                    _ => Writing::new("Amount", args)?,
                };
                let by = whole(&amount.apply("to", &[Value::Text("min".into())])?)?.rem_euclid(cycle);
                let start = self.minutes;
                self.minutes =
                    (self.minutes + if method == "add" { by } else { -by }).rem_euclid(cycle);
                // Forward from the earlier time to the later is the time added or taken away, on the clock's face.
                let (from, to) = if method == "add" { (start, self.minutes) } else { (self.minutes, start) };
                crate::certified!(
                    crate::school::measure::check_elapsed_minutes(from as u32, to as u32, cycle as u32, by as u32),
                    "clock time added or taken away failed proved elapsed-time check"
                );
            }
            ("until", [_]) => {
                let end = Self::new(args)?;
                if (end.style == Style::Face) != (self.style == Style::Face) {
                    return Err(bad());
                }
                let elapsed = (end.minutes - self.minutes).rem_euclid(cycle);
                crate::certified!(
                    crate::school::measure::check_elapsed_minutes(
                        self.minutes as u32,
                        end.minutes as u32,
                        cycle as u32,
                        elapsed as u32,
                    ),
                    "elapsed clock duration failed proved check"
                );
                return Ok(Value::Rational(Rational::from_i64(elapsed)));
            }
            ("as", [_]) if self.style == Style::Face => {
                return Err(MathError::DomainError(format!(
                    r#"as: {self} has no a.m. or p.m., so it is not known which half of the day it is in. Write it with a.m. or p.m.: Time("{self} p.m.").as("24")."#
                )))
            }
            ("as", [style]) => {
                self.style = match style.to_string().as_str() {
                    "12" => Style::Day,
                    "24" => Style::Military,
                    other => {
                        return Err(MathError::DomainError(format!(
                            r#"as takes "12" or "24", the clock to write the time on, and not "{other}": Time("7:15 p.m.").as("24") is 19:15."#
                        )))
                    }
                }
            }
            _ => return Err(bad()),
        }
        Ok(Value::Written(Writing::Time { clock: self }))
    }
}
impl fmt::Display for Clock {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}:{:02}", self.hour(), self.minutes % 60)?;
        if self.style == Style::Day {
            write!(f, " {}", self.half())?
        }
        Ok(())
    }
}
