//! Shared checked ASCII numeral reader. The caller determines the delimiter.
pub(super) type Read<'a, T> = Result<(T, &'a [u8]), ()>;
const MAX_PART: u128 = (1 << 127) - 1;

pub(super) fn head(s: &[u8]) -> u8 {
    if s.is_empty() {
        0
    } else {
        s[0]
    }
}

pub(super) fn tail(s: &[u8]) -> &[u8] {
    &s[1..]
}

pub(super) fn eat(s: &[u8], c: u8) -> Result<&[u8], ()> {
    if head(s) == c {
        Ok(tail(s))
    } else {
        Err(())
    }
}

// Reject leading zeros. The size check then limits recursion to 39 digits.
fn digits(s: &[u8], acc: u128) -> Read<'_, u128> {
    let c = head(s);
    if c < b'0' || c > b'9' {
        return Ok((acc, s));
    }
    let Some(tens) = acc.checked_mul(10) else {
        return Err(());
    };
    let Some(n) = tens.checked_add((c - b'0') as u128) else {
        return Err(());
    };
    if n > MAX_PART {
        return Err(());
    }
    digits(tail(s), n)
}

pub(super) fn unsigned(s: &[u8]) -> Read<'_, u128> {
    match head(s) {
        b'0' => Ok((0, tail(s))),
        b'1'..=b'9' => digits(s, 0),
        _ => Err(()),
    }
}
