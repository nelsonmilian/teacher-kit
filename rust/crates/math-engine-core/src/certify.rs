//! Where a value the engine worked out meets the proved checker it has to pass before it is returned.
//!
//! Outside a scope a failed check stops the program, as an assertion does. Inside a scope the failure is kept, the
//! work runs on, and the scope refuses its whole result: the only way to take a value out of a scope is through the
//! `Result` it gives. So a caller that opens a scope can answer "this could not be confirmed" where a trap would
//! have ended the WebAssembly instance, and no caller can come by an unchecked value.
//!
//! A scope also says which proved checkers its work passed, by the names the Rust source calls them. Reading a
//! written number is held to its checks like any other work and is not named: every check reads its numbers, so a
//! name earned there would say nothing of what was worked out.
use std::cell::{Cell, RefCell};
use std::collections::{BTreeMap, BTreeSet};
use std::fmt;

#[derive(Default)]
struct Frame {
    /// The checks passed, by where each is written: one entry a site however often it runs.
    sites: BTreeMap<(usize, usize), &'static str>,
    /// What ran on the proved code itself, by the name it gave.
    named: BTreeSet<&'static str>,
    failed: Vec<&'static str>,
}

thread_local! {
    static FRAMES: RefCell<Vec<Frame>> = const { RefCell::new(Vec::new()) };
    /// How many readings are open: while one is, a pass is not named.
    static READING: Cell<usize> = const { Cell::new(0) };
    #[cfg(feature = "fault")]
    static FAULT: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
}

/// What a scope refuses with: what each failed check says of itself.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Refused(pub Vec<&'static str>);

impl fmt::Display for Refused {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut said = self.0.clone();
        said.dedup();
        write!(f, "could not be confirmed. An internal check failed ({}), so nothing worked out here is used.", said.join("; "))
    }
}

/// The outcome of one check, written `certified!(check_sum(..), "what failed")` where the value is made.
/// `site` is the check as the source writes it, and `what` is what to say when it fails.
pub fn record(site: &'static str, ok: bool, what: &'static str) {
    #[cfg(feature = "fault")]
    let ok = ok && !FAULT.with(|f| f.replace(false));
    FRAMES.with(|frames| match frames.borrow_mut().last_mut() {
        None => assert!(ok, "{what}"),
        Some(frame) if ok => {
            if READING.with(Cell::get) == 0 {
                frame.sites.insert((site.as_ptr() as usize, site.len()), site);
            }
        }
        Some(frame) => frame.failed.push(what),
    })
}

/// Work that ran on the proved code itself, with no separate check to pass: named so a scope can say it ran.
/// A proved evaluator names each operation it carried, as `eval_subst:add`.
pub fn passed(name: &'static str) {
    if READING.with(Cell::get) == 0 {
        FRAMES.with(|frames| {
            if let Some(frame) = frames.borrow_mut().last_mut() {
                frame.named.insert(name);
            }
        });
    }
}

/// Read a written number, or move a value from one form to another: the work is held to its checks, and a scope
/// names none of them.
pub fn reading<T>(work: impl FnOnce() -> T) -> T {
    struct Open;
    impl Drop for Open {
        fn drop(&mut self) {
            READING.with(|open| open.set(open.get() - 1));
        }
    }
    READING.with(|open| open.set(open.get() + 1));
    let _open = Open;
    work()
}

/// Make the next check fail, to test that a failure is refused and not returned.
#[cfg(feature = "fault")]
pub fn fail_next() {
    FAULT.with(|f| f.set(true));
}

struct Open;

impl Drop for Open {
    fn drop(&mut self) {
        FRAMES.with(|frames| {
            frames.borrow_mut().pop();
        });
    }
}

/// Run `work` and give its value with the names of the proved checkers it passed, or refuse it where one failed.
/// A scope inside another hands what it passed to the outer one. What it refuses is the caller's to answer for.
pub fn scope<T>(work: impl FnOnce() -> T) -> Result<(T, Vec<String>), Refused> {
    FRAMES.with(|frames| frames.borrow_mut().push(Frame::default()));
    let open = Open;
    let value = work();
    let frame = FRAMES.with(|frames| frames.borrow_mut().last_mut().map(std::mem::take).unwrap_or_default());
    drop(open);
    FRAMES.with(|frames| {
        if let Some(outer) = frames.borrow_mut().last_mut() {
            outer.sites.extend(frame.sites.iter().map(|(at, site)| (*at, *site)));
            outer.named.extend(frame.named.iter().copied());
        }
    });
    if !frame.failed.is_empty() {
        return Err(Refused(frame.failed));
    }
    // The proved checkers a piece of source names: `check_sum` in `crate::school::fraction::check_sum(&a, &b, &out)`.
    let mut found: BTreeSet<String> = frame.named.iter().map(|name| name.to_string()).collect();
    for site in frame.sites.values() {
        for word in site.split(|c: char| !(c.is_ascii_alphanumeric() || c == '_')) {
            if word.starts_with("check_") {
                found.insert(word.to_string());
            }
        }
    }
    Ok((value, found.into_iter().collect()))
}

/// Hold a value to a proved check before it is returned: `certified!(check_sum(&a, &b, &out), "sum failed")`.
#[macro_export]
macro_rules! certified {
    ($ok:expr, $what:expr $(,)?) => {
        $crate::certify::record(stringify!($ok), $ok, $what)
    };
    ($ok:expr $(,)?) => {
        $crate::certify::record(stringify!($ok), $ok, stringify!($ok))
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check_sample(ok: bool) -> bool {
        ok
    }

    #[test]
    fn a_scope_names_the_checkers_its_work_passed_once_each() {
        let (value, passed) = scope(|| {
            for _ in 0..3 {
                crate::certified!(check_sample(true), "sample failed");
            }
            crate::certified!(1 + 1 == 2, "arithmetic failed");
            passed("eval_subst:add");
            7
        })
        .unwrap();
        assert_eq!(value, 7);
        assert_eq!(passed, ["check_sample", "eval_subst:add"]);
    }

    #[test]
    fn reading_is_held_to_its_checks_and_names_none() {
        let (_, passed) = scope(|| {
            reading(|| {
                crate::certified!(check_sample(true), "sample failed");
                super::passed("eval_subst:add");
            })
        })
        .unwrap();
        assert!(passed.is_empty(), "{passed:?}");
        let refused = scope(|| reading(|| crate::certified!(check_sample(false), "sample failed"))).unwrap_err();
        assert_eq!(refused.0, ["sample failed"]);
        // A reading that is over leaves the next check named.
        let (_, after) = scope(|| crate::certified!(check_sample(true), "sample failed")).unwrap();
        assert_eq!(after, ["check_sample"]);
    }

    #[test]
    fn a_failed_check_refuses_the_whole_scope_and_the_work_runs_on() {
        let mut reached = false;
        let refused = scope(|| {
            crate::certified!(check_sample(false), "sample failed");
            crate::certified!(check_sample(false), "sample failed");
            reached = true;
            7
        })
        .unwrap_err();
        assert!(reached);
        assert_eq!(refused.0, ["sample failed", "sample failed"]);
        assert_eq!(
            refused.to_string(),
            "could not be confirmed. An internal check failed (sample failed), so nothing worked out here is used."
        );
    }

    #[test]
    #[should_panic(expected = "sample failed")]
    fn outside_a_scope_a_failed_check_stops_the_program() {
        crate::certified!(check_sample(false), "sample failed");
    }

    #[test]
    fn an_inner_scope_keeps_its_failure_and_hands_on_what_it_passed() {
        let (inner, outer) = scope(|| {
            let passing = scope(|| crate::certified!(check_sample(true), "sample failed"));
            let failing = scope(|| crate::certified!(check_sample(false), "sample failed"));
            (passing.map(|(_, names)| names), failing.map(|_| ()))
        })
        .unwrap();
        assert_eq!(inner.0.unwrap(), ["check_sample"]);
        assert!(inner.1.is_err());
        assert_eq!(outer, ["check_sample"]);
    }

    #[test]
    fn a_scope_that_panics_leaves_no_frame_behind() {
        let caught = std::panic::catch_unwind(|| scope(|| panic!("unrelated")).map(|_: ((), _)| ()));
        assert!(caught.is_err());
        let after = std::panic::catch_unwind(|| crate::certified!(check_sample(false), "sample failed"));
        assert!(after.is_err(), "a check outside any scope stops the program again");
    }
}
