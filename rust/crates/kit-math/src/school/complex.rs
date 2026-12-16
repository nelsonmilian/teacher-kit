//! Complex number arithmetic certificates on exact `Ratio` values.
//!
//! Each checker is a total boolean function. It first refuses zero denominators on
//! every fraction it reads, then tests the exact complex-number identity.
use super::fraction::{is_zero, Ratio};

/// True when all six fractions are valid and (out_re, out_im) = (a_re + b_re, a_im + b_im).
pub fn check_complex_add(
    a_re: &Ratio,
    a_im: &Ratio,
    b_re: &Ratio,
    b_im: &Ratio,
    out_re: &Ratio,
    out_im: &Ratio,
) -> bool {
    if is_zero(&a_re.bottom)
        || is_zero(&a_im.bottom)
        || is_zero(&b_re.bottom)
        || is_zero(&b_im.bottom)
        || is_zero(&out_re.bottom)
        || is_zero(&out_im.bottom)
    {
        return false;
    }
    if (a_re.clone() + b_re.clone()) == *out_re {
        (a_im.clone() + b_im.clone()) == *out_im
    } else {
        false
    }
}

/// True when all six fractions are valid and (out_re, out_im) = (a_re - b_re, a_im - b_im).
pub fn check_complex_sub(
    a_re: &Ratio,
    a_im: &Ratio,
    b_re: &Ratio,
    b_im: &Ratio,
    out_re: &Ratio,
    out_im: &Ratio,
) -> bool {
    if is_zero(&a_re.bottom)
        || is_zero(&a_im.bottom)
        || is_zero(&b_re.bottom)
        || is_zero(&b_im.bottom)
        || is_zero(&out_re.bottom)
        || is_zero(&out_im.bottom)
    {
        return false;
    }
    if (a_re.clone() - b_re.clone()) == *out_re {
        (a_im.clone() - b_im.clone()) == *out_im
    } else {
        false
    }
}

/// True when all six fractions are valid and
/// out_re = a_re*b_re - a_im*b_im, out_im = a_re*b_im + a_im*b_re.
pub fn check_complex_mul(
    a_re: &Ratio,
    a_im: &Ratio,
    b_re: &Ratio,
    b_im: &Ratio,
    out_re: &Ratio,
    out_im: &Ratio,
) -> bool {
    if is_zero(&a_re.bottom)
        || is_zero(&a_im.bottom)
        || is_zero(&b_re.bottom)
        || is_zero(&b_im.bottom)
        || is_zero(&out_re.bottom)
        || is_zero(&out_im.bottom)
    {
        return false;
    }
    // Mutation site: change the `-` to `+` in the real part below
    // to break multiplication when both imaginary parts are nonzero.
    if (a_re.clone() * b_re.clone() - a_im.clone() * b_im.clone()) == *out_re {
        (a_re.clone() * b_im.clone() + a_im.clone() * b_re.clone()) == *out_im
    } else {
        false
    }
}

/// True when all six fractions are valid, b != 0 (i.e. !(is_zero(&b_re.top) && is_zero(&b_im.top))),
/// and out * b = a checked via check_complex_mul(out_re, out_im, b_re, b_im, a_re, a_im).
pub fn check_complex_div(
    a_re: &Ratio,
    a_im: &Ratio,
    b_re: &Ratio,
    b_im: &Ratio,
    out_re: &Ratio,
    out_im: &Ratio,
) -> bool {
    if is_zero(&a_re.bottom)
        || is_zero(&a_im.bottom)
        || is_zero(&b_re.bottom)
        || is_zero(&b_im.bottom)
        || is_zero(&out_re.bottom)
        || is_zero(&out_im.bottom)
    {
        return false;
    }
    if is_zero(&b_re.top) && is_zero(&b_im.top) {
        return false;
    }
    check_complex_mul(out_re, out_im, b_re, b_im, a_re, a_im)
}

/// True when all four fractions are valid and out_re = a_re, out_im = -a_im.
pub fn check_complex_conj(a_re: &Ratio, a_im: &Ratio, out_re: &Ratio, out_im: &Ratio) -> bool {
    if is_zero(&a_re.bottom)
        || is_zero(&a_im.bottom)
        || is_zero(&out_re.bottom)
        || is_zero(&out_im.bottom)
    {
        return false;
    }
    if *out_re == *a_re {
        (-a_im.clone()) == *out_im
    } else {
        false
    }
}

/// True when all three fractions are valid and out = a_re^2 + a_im^2.
pub fn check_complex_norm_sq(a_re: &Ratio, a_im: &Ratio, out: &Ratio) -> bool {
    if is_zero(&a_re.bottom) || is_zero(&a_im.bottom) || is_zero(&out.bottom) {
        return false;
    }
    (a_re.clone() * a_re.clone() + a_im.clone() * a_im.clone()) == *out
}

#[cfg(test)]
mod tests;
