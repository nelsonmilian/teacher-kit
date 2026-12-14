//! The letters a pack says are above zero, `letters = { x = "positive" }`, while one problem is checked.
//!
//! A letter left out stands for any real number, so the square root of x squared is |x|. A letter said to be above
//! zero is worked with as a book that says "assume the letters are positive" works with it: the root of x squared is
//! x, and ln(x^2 y) is 2 ln x + ln y. The set is held for one check at a time; the WebAssembly build is single-threaded.
use std::cell::RefCell;
use std::collections::BTreeSet;

thread_local! {
    static POSITIVE: RefCell<BTreeSet<char>> = const { RefCell::new(BTreeSet::new()) };
}

/// Whether the letter is said to be above zero.
pub fn positive(c: char) -> bool {
    POSITIVE.with(|p| p.borrow().contains(&c))
}

/// Whether any letter is said to be above zero.
pub fn any() -> bool {
    POSITIVE.with(|p| !p.borrow().is_empty())
}

/// Run `work` with these letters above zero, and put back the letters that held before, even if it panics.
pub fn with_positive<T>(letters: BTreeSet<char>, work: impl FnOnce() -> T) -> T {
    struct Restore(Option<BTreeSet<char>>);
    impl Drop for Restore {
        fn drop(&mut self) {
            if let Some(before) = self.0.take() {
                POSITIVE.with(|p| *p.borrow_mut() = before);
            }
        }
    }
    let before = POSITIVE.with(|p| p.replace(letters));
    let _restore = Restore(Some(before));
    work()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letters_hold_only_while_the_work_runs() {
        assert!(!positive('x'));
        let inside = with_positive(BTreeSet::from(['x']), || (positive('x'), positive('y'), any()));
        assert_eq!(inside, (true, false, true));
        assert!(!positive('x') && !any());
    }
}
