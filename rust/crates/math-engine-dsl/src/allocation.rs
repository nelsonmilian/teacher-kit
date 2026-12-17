use std::cmp::Ordering;
use std::collections::BinaryHeap;

use math_engine_core::{MathError, Rational, Value};
use num_traits::ToPrimitive;

use crate::classroom::{error, list, number, text};
use crate::data::rational;

const MAX_BITS: u64 = 4096;
const MAX_PACK_ITEMS: usize = 1000;
const MAX_STATES: usize = 500;
const MAX_DIVISOR_SEATS: usize = 50_000;
const MAX_VOTERS: usize = 12;

const PACKED_SAID: &str = "packed takes the sizes, what one bin holds and how to pack: packed([7, 6, 5, 4], 10), or with \"decreasing\", \"next\", \"best\" or \"worst\", as in packed(sizes, 10, \"best decreasing\").";
const APPORTION_SAID: &str = "apportion takes the populations, the seats and the method: apportion([3200, 1800, 5000], 10, \"hamilton\"). The methods are hamilton, jefferson, adams, webster and huntington-hill.";
const APPORTION_TIE: &str =
    "apportion: two of these tie for the last seat, so the method does not say which gets it.";
const POWER_SAID: &str = "power takes the weights, the quota and the index: power([4, 3, 2], 6, \"banzhaf\") or power([4, 3, 2], 6, \"shapley\"), for at most 12 voters.";

pub fn allocation(name: &str, args: &[Value]) -> Result<Value, MathError> {
    match name {
        "packed" => packed(args),
        "apportion" => apportion(args),
        "power" => power(args),
        _ => Err(MathError::DomainError(format!(
            "unknown allocation function: {name}"
        ))),
    }
}

fn check_bits(r: &Rational, ctx: &str) -> Result<(), MathError> {
    if r.bits() > MAX_BITS {
        return Err(MathError::DomainError(format!(
            "{ctx}: fraction grew too large"
        )));
    }
    Ok(())
}

fn normalize_label(s: &str) -> String {
    s.chars()
        .filter(|c| !c.is_whitespace() && !matches!(c, '-' | '_' | '/' | '.' | '–' | '—'))
        .flat_map(|c| c.to_lowercase())
        .collect()
}

#[derive(Copy, Clone, Eq, PartialEq)]
enum PackWay {
    First,
    Next,
    Best,
    Worst,
}

struct Bin {
    items: Vec<Value>,
    left: Rational,
}

fn packed(args: &[Value]) -> Result<Value, MathError> {
    let (sizes_v, room_v, how_v) = match args {
        [s, r] => (s, r, None),
        [s, r, h] => (s, r, Some(h)),
        _ => return Err(error(PACKED_SAID)),
    };
    let sizes = list(sizes_v)?;
    if sizes.is_empty() {
        return Err(error(PACKED_SAID));
    }
    if sizes.len() > MAX_PACK_ITEMS {
        return Err(error("packed: too many items (at most 1000)."));
    }
    let hold = rational(room_v)?;
    check_bits(&hold, "packed")?;
    let mut chosen: Option<PackWay> = None;
    let mut down = false;
    if let Some(v) = how_v {
        for word in text(v)?
            .to_lowercase()
            .split(|c: char| c.is_whitespace() || c == '-')
        {
            let next = match word {
                "" | "fit" => continue,
                "decreasing" => {
                    down = true;
                    continue;
                }
                "first" => PackWay::First,
                "next" => PackWay::Next,
                "best" => PackWay::Best,
                "worst" => PackWay::Worst,
                _ => return Err(error(PACKED_SAID)),
            };
            if let Some(prev) = chosen {
                if prev != next {
                    return Err(error(PACKED_SAID));
                }
            }
            chosen = Some(next);
        }
    }
    let way = chosen.unwrap_or(PackWay::First);
    let mut all = Vec::with_capacity(sizes.len());
    for item in sizes {
        let x = rational(item)?;
        check_bits(&x, "packed")?;
        if x.is_negative() || x.is_zero() || x > hold {
            return Err(MathError::DomainError(format!(
                "packed: {x} does not go into a bin that holds {hold}."
            )));
        }
        all.push(x);
    }
    if down {
        all.sort_by(|a, b| b.cmp(a));
    }
    let mut bins: Vec<Bin> = Vec::new();
    for x in all {
        let at = match way {
            PackWay::First => bins.iter().position(|b| b.left >= x),
            PackWay::Next => bins.last().and_then(|b| {
                if b.left >= x {
                    Some(bins.len() - 1)
                } else {
                    None
                }
            }),
            PackWay::Best => bins
                .iter()
                .enumerate()
                .filter(|(_, b)| b.left >= x)
                .min_by(|(i, a), (j, b)| a.left.cmp(&b.left).then_with(|| i.cmp(j)))
                .map(|(i, _)| i),
            PackWay::Worst => bins
                .iter()
                .enumerate()
                .filter(|(_, b)| b.left >= x)
                .max_by(|(i, a), (j, b)| a.left.cmp(&b.left).then_with(|| j.cmp(i)))
                .map(|(i, _)| i),
        };
        match at.and_then(|i| bins.get_mut(i)) {
            Some(bin) => {
                let rem = bin.left.clone() - x.clone();
                check_bits(&rem, "packed")?;
                bin.left = rem;
                bin.items.push(Value::Rational(x));
            }
            None => {
                let rem = hold.clone() - x.clone();
                check_bits(&rem, "packed")?;
                bins.push(Bin {
                    items: vec![Value::Rational(x)],
                    left: rem,
                });
            }
        }
    }
    Ok(Value::List(
        bins.into_iter().map(|b| Value::List(b.items)).collect(),
    ))
}

#[derive(Copy, Clone, Eq, PartialEq)]
enum ApportionMethod {
    Hamilton,
    Jefferson,
    Adams,
    Webster,
    Hill,
}

#[derive(Eq, PartialEq)]
struct Claim {
    score: Rational,
    idx: usize,
}

impl Ord for Claim {
    fn cmp(&self, other: &Self) -> Ordering {
        self.score
            .cmp(&other.score)
            .then_with(|| other.idx.cmp(&self.idx))
    }
}

impl PartialOrd for Claim {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

fn divisor_claim(
    method: ApportionMethod,
    base: &Rational,
    seats: i64,
) -> Result<Rational, MathError> {
    let denom = match method {
        ApportionMethod::Jefferson => seats.checked_add(1),
        ApportionMethod::Webster => seats.checked_mul(2).and_then(|v| v.checked_add(1)),
        ApportionMethod::Adams => Some(seats),
        ApportionMethod::Hill => seats
            .checked_add(1)
            .and_then(|next| seats.checked_mul(next)),
        ApportionMethod::Hamilton => return Err(error(APPORTION_SAID)),
    }
    .ok_or_else(|| error("apportion: divisor overflow"))?;
    let score = base.checked_div(&Rational::from_i64(denom))?;
    check_bits(&score, "apportion")?;
    Ok(score)
}

fn apportion(args: &[Value]) -> Result<Value, MathError> {
    let (counts_v, seats_v, method_v) = match args {
        [c, s, m] => (c, s, m),
        _ => return Err(error(APPORTION_SAID)),
    };
    let method = match normalize_label(text(method_v)?).as_str() {
        "hamilton" => ApportionMethod::Hamilton,
        "jefferson" => ApportionMethod::Jefferson,
        "adams" => ApportionMethod::Adams,
        "webster" => ApportionMethod::Webster,
        "hill" | "huntingtonhill" => ApportionMethod::Hill,
        _ => return Err(error(APPORTION_SAID)),
    };
    let counts = list(counts_v)?;
    if counts.len() < 2 {
        return Err(error(APPORTION_SAID));
    }
    if counts.len() > MAX_STATES {
        return Err(error("apportion: too many states (at most 500)."));
    }
    let mut people = Vec::with_capacity(counts.len());
    for item in counts {
        let p = rational(item)?;
        check_bits(&p, "apportion")?;
        if p.is_negative() || p.is_zero() {
            return Err(error(APPORTION_SAID));
        }
        people.push(p);
    }
    let seats_r = rational(seats_v)?;
    if !seats_r.is_integer() || seats_r.is_negative() || seats_r.is_zero() {
        return Err(error(APPORTION_SAID));
    }
    let total = (seats_r.numer() / seats_r.denom())
        .to_i64()
        .ok_or_else(|| error("apportion: seat count out of range"))?;
    if method == ApportionMethod::Hamilton {
        let mut all = Rational::zero();
        for p in &people {
            all = all + p.clone();
            check_bits(&all, "apportion")?;
        }
        let total_r = Rational::from_i64(total);
        let mut got = vec![0i64; people.len()];
        let mut parts = Vec::with_capacity(people.len());
        let mut assigned = 0i64;
        for (i, p) in people.iter().enumerate() {
            let share = (p.clone() * total_r.clone()).checked_div(&all)?;
            check_bits(&share, "apportion")?;
            let whole = (share.numer() / share.denom())
                .to_i64()
                .ok_or_else(|| error("apportion: seat count out of range"))?;
            got[i] = whole;
            assigned = assigned
                .checked_add(whole)
                .ok_or_else(|| error("apportion: seat count out of range"))?;
            parts.push((i, share - Rational::from_i64(whole)));
        }
        let spare = total
            .checked_sub(assigned)
            .and_then(|s| usize::try_from(s).ok())
            .ok_or_else(|| error("apportion: seat count out of range"))?;
        parts.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
        if spare > 0 && spare < parts.len() && parts[spare - 1].1 == parts[spare].1 {
            return Err(error(APPORTION_TIE));
        }
        for &(idx, _) in parts.iter().take(spare) {
            got[idx] += 1;
        }
        return Ok(Value::List(got.into_iter().map(number).collect()));
    }
    let total_u = usize::try_from(total).map_err(|_| error("apportion: too many seats"))?;
    if total_u > MAX_DIVISOR_SEATS {
        return Err(error(
            "apportion: too many seats for divisor method (at most 50000).",
        ));
    }
    let needs_one = matches!(method, ApportionMethod::Adams | ApportionMethod::Hill);
    if needs_one && total_u < people.len() {
        return Err(error(
            "apportion: this method gives each of them a seat first, and there are fewer seats than that.",
        ));
    }
    let bases = if method == ApportionMethod::Hill {
        let mut sq = Vec::with_capacity(people.len());
        for p in people {
            let p2 = p.clone() * p;
            check_bits(&p2, "apportion")?;
            sq.push(p2);
        }
        sq
    } else {
        people
    };
    let mut got = vec![if needs_one { 1i64 } else { 0i64 }; bases.len()];
    let mut remaining = if needs_one {
        total_u - bases.len()
    } else {
        total_u
    };
    if remaining > 0 {
        let mut heap = BinaryHeap::with_capacity(bases.len());
        for (idx, base) in bases.iter().enumerate() {
            heap.push(Claim {
                score: divisor_claim(method, base, got[idx])?,
                idx,
            });
        }
        while remaining > 0 {
            let first = match heap.pop() {
                Some(c) => c,
                None => break,
            };
            let top = first.score;
            let mut tied = vec![first.idx];
            while let Some(peek) = heap.peek() {
                if peek.score == top {
                    if let Some(c) = heap.pop() {
                        tied.push(c.idx);
                    }
                } else {
                    break;
                }
            }
            if tied.len() > remaining {
                return Err(error(APPORTION_TIE));
            }
            remaining -= tied.len();
            for idx in tied {
                got[idx] += 1;
                if remaining > 0 {
                    heap.push(Claim {
                        score: divisor_claim(method, &bases[idx], got[idx])?,
                        idx,
                    });
                }
            }
        }
    }
    Ok(Value::List(got.into_iter().map(number).collect()))
}

#[derive(Copy, Clone, Eq, PartialEq)]
enum PowerIndex {
    Banzhaf,
    Shapley,
}

fn power(args: &[Value]) -> Result<Value, MathError> {
    let (weights_v, quota_v, index_v) = match args {
        [w, q, i] => (w, q, i),
        _ => return Err(error(POWER_SAID)),
    };
    let label = normalize_label(text(index_v)?);
    if !label.chars().all(|c| c.is_ascii_alphabetic())
        || (label.contains("banzhaf") && label.contains("shapley"))
    {
        return Err(error(POWER_SAID));
    }
    let way = if label.starts_with("banzhaf") {
        PowerIndex::Banzhaf
    } else if label.starts_with("shapley") {
        PowerIndex::Shapley
    } else {
        return Err(error(POWER_SAID));
    };
    let weights = list(weights_v)?;
    if weights.is_empty() || weights.len() > MAX_VOTERS {
        return Err(error(POWER_SAID));
    }
    let mut all = Vec::with_capacity(weights.len());
    let mut total = Rational::zero();
    for item in weights {
        let w = rational(item)?;
        check_bits(&w, "power")?;
        if w.is_negative() {
            return Err(error("power: weights must be nonnegative."));
        }
        total = total + w.clone();
        check_bits(&total, "power")?;
        all.push(w);
    }
    let need = rational(quota_v)?;
    check_bits(&need, "power")?;
    if need.is_negative() || need.is_zero() {
        return Err(error("power: quota must be positive."));
    }
    if need > total {
        return Err(error("power: all of them together do not reach the quota."));
    }
    let size = all.len();
    let mut orders = [1i64; MAX_VOTERS + 1];
    for i in 1..=size {
        orders[i] = orders[i - 1]
            .checked_mul(i as i64)
            .ok_or_else(|| error("power: factorial overflow"))?;
    }
    let subsets = 1usize << size;
    let mut subset_weights = Vec::with_capacity(subsets);
    let mut wins = Vec::with_capacity(subsets);
    subset_weights.push(Rational::zero());
    wins.push(false);
    for mask in 1..subsets {
        let bit = mask.trailing_zeros() as usize;
        let w = subset_weights[mask ^ (1 << bit)].clone() + all[bit].clone();
        check_bits(&w, "power")?;
        wins.push(w >= need);
        subset_weights.push(w);
    }
    let mut count = vec![0i64; size];
    for mask in 0..subsets {
        let mask_wins = wins[mask];
        let members = mask.count_ones() as usize;
        for i in 0..size {
            let bit = 1usize << i;
            let inside = (mask & bit) != 0;
            let delta = match way {
                PowerIndex::Banzhaf if mask_wins && inside && !wins[mask ^ bit] => 1,
                PowerIndex::Shapley if !mask_wins && !inside && wins[mask | bit] => orders[members]
                    .checked_mul(orders[size - members - 1])
                    .ok_or_else(|| error("power: count overflow"))?,
                _ => 0,
            };
            if delta != 0 {
                count[i] = count[i]
                    .checked_add(delta)
                    .ok_or_else(|| error("power: count overflow"))?;
            }
        }
    }
    let mut whole = 0i64;
    for &c in &count {
        whole = whole
            .checked_add(c)
            .ok_or_else(|| error("power: count overflow"))?;
    }
    if whole == 0 {
        return Err(error("power: all of them together do not reach the quota."));
    }
    let whole_r = Rational::from_i64(whole);
    let mut out = Vec::with_capacity(size);
    for c in count {
        out.push(Value::Rational(
            Rational::from_i64(c).checked_div(&whole_r)?,
        ));
    }
    Ok(Value::List(out))
}
