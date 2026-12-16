//! Checkers for Euclidean division, divisibility, GCD, LCM, factor products, and parity, on exact
//! whole numbers. A checker takes a certificate and answers whether the certificate is right. Each
//! multiplication and each sum and difference is checked for overflow, and an overflow refuses the
//! certificate.
//!
//! A GCD certificate is a divisor of both inputs with a Bézout witness. The witness proves that no
//! larger divisor shares both inputs, so the divisor is the greatest one. An LCM certificate is a
//! GCD certificate plus the product of one quotient and the other input, which avoids the product
//! of both inputs.

/// `b * q + r = a` with `0 <= r < b`, the Euclidean division of `a` by `b`.
pub fn check_div_rem(a: u128, b: u128, q: u128, r: u128) -> bool {
    if b == 0 || r >= b {
        return false;
    }
    let Some(bq) = b.checked_mul(q) else {
        return false;
    };
    let Some(total) = bq.checked_add(r) else {
        return false;
    };
    total == a
}

/// `d * k = a`, so `d` divides `a` with quotient `k`.
pub fn check_divides(d: u128, a: u128, k: u128) -> bool {
    let Some(prod) = d.checked_mul(k) else {
        return false;
    };
    prod == a
}

/// `g` is the greatest common divisor of `a` and `b`: `g * qa = a`, `g * qb = b`, and a Bézout
/// witness `s * qa - t * qb = 1` (or `t * qb - s * qa = 1` when `sub_ab` is false).
pub fn check_gcd(
    a: u128,
    b: u128,
    g: u128,
    qa: u128,
    qb: u128,
    s: u128,
    t: u128,
    sub_ab: bool,
) -> bool {
    if a == 0 && b == 0 {
        return g == 0;
    }
    if g == 0 {
        return false;
    }
    let Some(pa) = g.checked_mul(qa) else {
        return false;
    };
    if pa != a {
        return false;
    }
    let Some(pb) = g.checked_mul(qb) else {
        return false;
    };
    if pb != b {
        return false;
    }
    let Some(sq) = s.checked_mul(qa) else {
        return false;
    };
    let Some(tq) = t.checked_mul(qb) else {
        return false;
    };
    if sub_ab {
        match sq.checked_sub(tq) {
            Some(d) => d == 1,
            None => false,
        }
    } else {
        match tq.checked_sub(sq) {
            Some(d) => d == 1,
            None => false,
        }
    }
}

/// `l` is the least common multiple of `a` and `b`, from the GCD certificate `(g, qa, qb, s, t)`
/// and `l = qa * b`.
pub fn check_lcm(
    a: u128,
    b: u128,
    g: u128,
    l: u128,
    qa: u128,
    qb: u128,
    s: u128,
    t: u128,
    sub_ab: bool,
) -> bool {
    if a == 0 || b == 0 {
        return l == 0;
    }
    if !check_gcd(a, b, g, qa, qb, s, t, sub_ab) {
        return false;
    }
    match qa.checked_mul(b) {
        Some(prod) => prod == l,
        None => false,
    }
}

/// The product of a list of factors, each at least 2, starting from `acc`. `None` on a factor below
/// 2 or on overflow.
fn product_slice(factors: &[u128], acc: u128) -> Option<u128> {
    if factors.is_empty() {
        return Some(acc);
    }
    let f = factors[0];
    if f < 2 {
        return None;
    }
    let Some(next) = acc.checked_mul(f) else {
        return None;
    };
    product_slice(&factors[1..], next)
}

/// `n` is the product of the factors in `factors`, each at least 2, with the empty product equal
/// to 1.
pub fn check_factor_product(n: u128, factors: &[u128]) -> bool {
    match product_slice(factors, 1) {
        Some(p) => p == n,
        None => false,
    }
}

/// `n` is even with `half = n / 2` when `is_even` is true, and odd with `n = 2 * half + 1`
/// otherwise.
pub fn check_parity(n: u128, is_even: bool, half: u128) -> bool {
    let Some(two_k) = half.checked_mul(2) else {
        return false;
    };
    if is_even {
        two_k == n
    } else {
        match two_k.checked_add(1) {
            Some(odd) => odd == n,
            None => false,
        }
    }
}

#[cfg(test)]
mod tests;
