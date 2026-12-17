//! Place value, representation, count, and partition checkers for exact school arithmetic.
use super::fraction::{from_u128_pair, is_zero, Ratio};

/// Evaluate base-10 digits given least-significant first.
fn eval_base10(digits_lsb: &[u8], place: u128, acc: u128) -> Option<u128> {
    if digits_lsb.is_empty() {
        return Some(acc);
    }
    let d = digits_lsb[0];
    if d > 9 {
        return None;
    }
    let Some(term) = (d as u128).checked_mul(place) else {
        return None;
    };
    let Some(next_acc) = acc.checked_add(term) else {
        return None;
    };
    if digits_lsb.len() == 1 {
        return Some(next_acc);
    }
    let Some(next_place) = place.checked_mul(10) else {
        return None;
    };
    eval_base10(&digits_lsb[1..], next_place, next_acc)
}

/// True when `digits_lsb` expands in base 10 to `out`.
pub fn check_place_value(digits_lsb: &[u8], out: u128) -> bool {
    match eval_base10(digits_lsb, 1, 0) {
        Some(v) => v == out,
        None => false,
    }
}

/// True when `±(whole + num/den) = out` with a proper fraction and a valid output denominator.
pub fn check_mixed_number(
    negative: bool,
    whole: u128,
    num: u128,
    den: u128,
    out: &Ratio,
) -> bool {
    if den == 0 || num >= den || is_zero(&out.bottom) {
        return false;
    }
    let w = from_u128_pair(whole, 1);
    let f = from_u128_pair(num, den);
    let sum = w + f;
    let expected = if negative { -sum } else { sum };
    expected == *out
}

/// `10^exp` when it fits in `u128`.
fn pow10_u128(exp: u8) -> Option<u128> {
    if exp == 0 {
        return Some(1);
    }
    let Some(prev) = pow10_u128(exp - 1) else {
        return None;
    };
    prev.checked_mul(10)
}

/// True when `±digits / 10^scale = out` and `out` has a nonzero denominator.
pub fn check_decimal_rep(negative: bool, digits: u128, scale: u8, out: &Ratio) -> bool {
    if is_zero(&out.bottom) {
        return false;
    }
    let Some(den) = pow10_u128(scale) else {
        return false;
    };
    let mag = from_u128_pair(digits, den);
    let expected = if negative { -mag } else { mag };
    expected == *out
}

/// Sum a slice of counts with checked addition.
fn sum_slice(groups: &[u128], acc: u128) -> Option<u128> {
    if groups.is_empty() {
        return Some(acc);
    }
    let Some(next) = acc.checked_add(groups[0]) else {
        return None;
    };
    sum_slice(&groups[1..], next)
}

/// True when the sum of `groups` equals `total`.
pub fn check_count_sum(groups: &[u128], total: u128) -> bool {
    match sum_slice(groups, 0) {
        Some(v) => v == total,
        None => false,
    }
}

/// True when `total` divided into `parts` equal shares gives `share`.
pub fn check_partition(total: &Ratio, parts: u128, share: &Ratio) -> bool {
    if parts == 0 || is_zero(&total.bottom) || is_zero(&share.bottom) {
        return false;
    }
    (share.clone() * from_u128_pair(parts, 1)) == *total
}

// A fraction in words, as Florida writes it: four-thirds in word form and 4 thirds in numeral-word form, for tops
// from 1 to 20 and bottoms from 2 to 12. Each word is a table entry of plain bytes.
const ONE: [u8; 3] = *b"one";
const TWO: [u8; 3] = *b"two";
const THREE: [u8; 5] = *b"three";
const FOUR: [u8; 4] = *b"four";
const FIVE: [u8; 4] = *b"five";
const SIX: [u8; 3] = *b"six";
const SEVEN: [u8; 5] = *b"seven";
const EIGHT: [u8; 5] = *b"eight";
const NINE: [u8; 4] = *b"nine";
const TEN: [u8; 3] = *b"ten";
const ELEVEN: [u8; 6] = *b"eleven";
const TWELVE: [u8; 6] = *b"twelve";
const THIRTEEN: [u8; 8] = *b"thirteen";
const FOURTEEN: [u8; 8] = *b"fourteen";
const FIFTEEN: [u8; 7] = *b"fifteen";
const SIXTEEN: [u8; 7] = *b"sixteen";
const SEVENTEEN: [u8; 9] = *b"seventeen";
const EIGHTEEN: [u8; 8] = *b"eighteen";
const NINETEEN: [u8; 8] = *b"nineteen";
const TWENTY: [u8; 6] = *b"twenty";
const N1: [u8; 1] = *b"1";
const N2: [u8; 1] = *b"2";
const N3: [u8; 1] = *b"3";
const N4: [u8; 1] = *b"4";
const N5: [u8; 1] = *b"5";
const N6: [u8; 1] = *b"6";
const N7: [u8; 1] = *b"7";
const N8: [u8; 1] = *b"8";
const N9: [u8; 1] = *b"9";
const N10: [u8; 2] = *b"10";
// Written out byte by byte: the translation to Lean does not take a byte string of one repeated byte.
const N11: [u8; 2] = [b'1', b'1'];
const N12: [u8; 2] = *b"12";
const N13: [u8; 2] = *b"13";
const N14: [u8; 2] = *b"14";
const N15: [u8; 2] = *b"15";
const N16: [u8; 2] = *b"16";
const N17: [u8; 2] = *b"17";
const N18: [u8; 2] = *b"18";
const N19: [u8; 2] = *b"19";
const N20: [u8; 2] = *b"20";
const HALF: [u8; 4] = *b"half";
const HALVES: [u8; 6] = *b"halves";
const THIRD: [u8; 5] = *b"third";
const THIRDS: [u8; 6] = *b"thirds";
const FOURTH: [u8; 6] = *b"fourth";
const FOURTHS: [u8; 7] = *b"fourths";
const FIFTH: [u8; 5] = *b"fifth";
const FIFTHS: [u8; 6] = *b"fifths";
const SIXTH: [u8; 5] = *b"sixth";
const SIXTHS: [u8; 6] = *b"sixths";
const SEVENTH: [u8; 7] = *b"seventh";
const SEVENTHS: [u8; 8] = *b"sevenths";
const EIGHTH: [u8; 6] = *b"eighth";
const EIGHTHS: [u8; 7] = *b"eighths";
const NINTH: [u8; 5] = *b"ninth";
const NINTHS: [u8; 6] = *b"ninths";
const TENTH: [u8; 5] = *b"tenth";
const TENTHS: [u8; 6] = *b"tenths";
const ELEVENTH: [u8; 8] = *b"eleventh";
const ELEVENTHS: [u8; 9] = *b"elevenths";
const TWELFTH: [u8; 7] = *b"twelfth";
const TWELFTHS: [u8; 8] = *b"twelfths";
const HYPHEN: [u8; 1] = *b"-";
const SPACE: [u8; 1] = *b" ";
const NOTHING: [u8; 0] = [];

/// The word for a count from 1 to 20, or nothing.
fn count_word(n: u128) -> &'static [u8] {
    match n {
        1 => &ONE,
        2 => &TWO,
        3 => &THREE,
        4 => &FOUR,
        5 => &FIVE,
        6 => &SIX,
        7 => &SEVEN,
        8 => &EIGHT,
        9 => &NINE,
        10 => &TEN,
        11 => &ELEVEN,
        12 => &TWELVE,
        13 => &THIRTEEN,
        14 => &FOURTEEN,
        15 => &FIFTEEN,
        16 => &SIXTEEN,
        17 => &SEVENTEEN,
        18 => &EIGHTEEN,
        19 => &NINETEEN,
        20 => &TWENTY,
        _ => &NOTHING,
    }
}

/// The numeral for a count from 1 to 20, or nothing.
fn count_numeral(n: u128) -> &'static [u8] {
    match n {
        1 => &N1,
        2 => &N2,
        3 => &N3,
        4 => &N4,
        5 => &N5,
        6 => &N6,
        7 => &N7,
        8 => &N8,
        9 => &N9,
        10 => &N10,
        11 => &N11,
        12 => &N12,
        13 => &N13,
        14 => &N14,
        15 => &N15,
        16 => &N16,
        17 => &N17,
        18 => &N18,
        19 => &N19,
        20 => &N20,
        _ => &NOTHING,
    }
}

/// The name of one part, or of more than one, of a whole cut into 2 to 12 equal parts, or nothing.
fn part_word(bottom: u128, one: bool) -> &'static [u8] {
    match bottom {
        2 => if one { &HALF } else { &HALVES },
        3 => if one { &THIRD } else { &THIRDS },
        4 => if one { &FOURTH } else { &FOURTHS },
        5 => if one { &FIFTH } else { &FIFTHS },
        6 => if one { &SIXTH } else { &SIXTHS },
        7 => if one { &SEVENTH } else { &SEVENTHS },
        8 => if one { &EIGHTH } else { &EIGHTHS },
        9 => if one { &NINTH } else { &NINTHS },
        10 => if one { &TENTH } else { &TENTHS },
        11 => if one { &ELEVENTH } else { &ELEVENTHS },
        12 => if one { &TWELFTH } else { &TWELFTHS },
        _ => &NOTHING,
    }
}

/// What follows `word` in `text`, when `text` begins with it.
fn after<'a>(text: &'a [u8], word: &[u8]) -> Option<&'a [u8]> {
    if word.is_empty() {
        return Some(text);
    }
    if text.is_empty() || text[0] != word[0] {
        return None;
    }
    after(&text[1..], &word[1..])
}

/// True when `text` is `top/bottom` in word form (`four-thirds`), or with `numeral` in numeral-word form (`4 thirds`):
/// the count, a hyphen or a space, and the name of the parts, singular for one part. Tops from 1 to 20, bottoms from
/// 2 to 12.
pub fn check_fraction_words(top: u128, bottom: u128, numeral: bool, text: &[u8]) -> bool {
    let count = if numeral { count_numeral(top) } else { count_word(top) };
    let part = part_word(bottom, top == 1);
    if count.is_empty() || part.is_empty() {
        return false;
    }
    let gap: &[u8] = if numeral { &SPACE } else { &HYPHEN };
    let Some(rest) = after(text, count) else {
        return false;
    };
    let Some(rest) = after(rest, gap) else {
        return false;
    };
    match after(rest, part) {
        Some(end) => end.is_empty(),
        None => false,
    }
}

#[cfg(test)]
mod tests;
