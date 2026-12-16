use std::collections::BTreeMap;

use num_bigint::BigInt;
use num_traits::{One, ToPrimitive};

use crate::{MathError, Rational};

pub fn factorial(n: u64) -> Result<Rational, MathError> {
    if n > 200 {
        return Err(MathError::Overflow("factorial argument exceeds 200".into()));
    }
    let mut acc = BigInt::one();
    for k in 2..=n {
        acc *= k;
    }
    if n <= 34 {
        let f: u128 = (&acc).try_into().expect("n <= 34 fits u128");
        assert!(
            crate::school::stats::check_factorial(n as u32, f),
            "factorial failed proved check"
        );
    }
    Rational::new(acc, BigInt::one())
}

pub fn arrange(n: u64, k: u64) -> Result<Rational, MathError> {
    if k > n {
        return Ok(Rational::zero());
    }
    if n > 500 {
        return Err(MathError::Overflow("arrange n exceeds 500".into()));
    }
    let mut acc = BigInt::one();
    for j in 0..k {
        acc *= n - j;
    }
    if n <= 34 {
        let fact = |m: u64| -> u128 { (1..=m as u128).product() };
        let fn_ = fact(n);
        let fnk = fact(n - k);
        let fk = fact(k);
        let perm: u128 = (&acc).try_into().expect("perm fits u128");
        let comb = perm / fk;
        assert!(
            crate::school::stats::check_perm_comb(n as u32, k as u32, fn_, fnk, fk, perm, comb),
            "arrange failed proved perm/comb check"
        );
    }
    Rational::new(acc, BigInt::one())
}

pub fn choose(n: u64, k: u64) -> Result<Rational, MathError> {
    if k > n {
        return Ok(Rational::zero());
    }
    if n > 500 {
        return Err(MathError::Overflow("choose n exceeds 500".into()));
    }
    let r = k.min(n - k);
    let mut acc = BigInt::one();
    for j in 1..=r {
        acc = (acc * (n - r + j)) / j;
    }
    if n <= 34 {
        let fact = |m: u64| -> u128 { (1..=m as u128).product() };
        let fn_ = fact(n);
        let fnk = fact(n - k);
        let fk = fact(k);
        let comb: u128 = (&acc).try_into().expect("comb fits u128");
        let perm = comb * fk;
        assert!(
            crate::school::stats::check_perm_comb(n as u32, k as u32, fn_, fnk, fk, perm, comb),
            "choose failed proved perm/comb check"
        );
    }
    Rational::new(acc, BigInt::one())
}

/// Exact prime factorization of `n >= 2` in ascending order with multiplicity. Trial division goes up to the cube
/// root of what is left; what remains then is a prime, the square of a prime, or two primes, and the last of these is
/// split only when one of them is small enough to find, so no input runs long.
pub fn prime_factors(mut n: u64) -> Result<Vec<u64>, MathError> {
    if n < 2 {
        return Err(MathError::DomainError(
            "prime factorization requires an integer >= 2".into(),
        ));
    }
    let orig = n;
    let mut out = Vec::new();
    let mut d = 2u64;
    while (d as u128) * (d as u128) * (d as u128) <= n as u128 {
        while n % d == 0 {
            out.push(d);
            n /= d;
        }
        d += if d == 2 { 1 } else { 2 };
    }
    if n > 1 {
        let r = n.isqrt();
        if r * r == n && is_prime(r) {
            out.push(r);
            out.push(r);
        } else if is_prime(n) {
            out.push(n);
        } else {
            // Two primes, each above the cube root: Pollard's rho finds one in about n^(1/4) steps, some tens of
            // thousands at most.
            let f = rho_factor(n).ok_or_else(|| {
                MathError::Overflow(format!("{n} is the product of two primes too large to find here"))
            })?;
            let f = f.min(n / f);
            out.push(f);
            out.push(n / f);
        }
    }
    let factors_u128: Vec<u128> = out.iter().map(|&f| f as u128).collect();
    assert!(
        crate::school::divisibility::check_factor_product(orig as u128, &factors_u128),
        "prime_factors failed proved factor-product check"
    );
    Ok(out)
}

/// A factor of `n`, which is odd and the product of two primes: Pollard's rho with Brent's cycle finding, tried with
/// one constant after another. Every factor it returns divides n, so it is never wrong, only possibly slow, and the
/// tries are bounded.
fn rho_factor(n: u64) -> Option<u64> {
    let mul = |a: u64, b: u64| ((a as u128 * b as u128) % n as u128) as u64;
    for c in 1..64u64 {
        let f = |x: u64| (mul(x, x) + c) % n;
        let (mut y, mut r, mut q, mut g) = (2u64, 1u64, 1u64, 1u64);
        let mut x = y;
        let mut ys = y;
        let mut spent = 0u64;
        while g == 1 && spent < 1 << 22 {
            x = y;
            for _ in 0..r {
                y = f(y);
            }
            let mut k = 0;
            while k < r && g == 1 {
                ys = y;
                for _ in 0..128.min(r - k) {
                    y = f(y);
                    q = mul(q, x.abs_diff(y));
                }
                g = gcd_u64(q, n);
                k += 128;
            }
            spent += r;
            r *= 2;
        }
        if g == n {
            loop {
                ys = f(ys);
                g = gcd_u64(x.abs_diff(ys), n);
                if g > 1 {
                    break;
                }
            }
        }
        if g > 1 && g < n {
            return Some(g);
        }
    }
    None
}

fn gcd_u64(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

/// Whether `n` is prime: a Miller-Rabin test with the bases that decide every 64-bit number exactly.
pub fn is_prime(n: u64) -> bool {
    assert!(
        crate::school::divisibility::check_parity(n as u128, n % 2 == 0, (n / 2) as u128),
        "is_prime parity failed proved check"
    );
    if n < 2 {
        return false;
    }
    for p in [2u64, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37] {
        if n % p == 0 {
            return n == p;
        }
    }
    let mul = |a: u64, b: u64| ((a as u128 * b as u128) % n as u128) as u64;
    let pow = |mut b: u64, mut e: u64| {
        let mut r = 1u64;
        b %= n;
        while e > 0 {
            if e & 1 == 1 {
                r = mul(r, b);
            }
            b = mul(b, b);
            e >>= 1;
        }
        r
    };
    let (mut d, mut s) = (n - 1, 0u32);
    while d % 2 == 0 {
        d /= 2;
        s += 1;
    }
    'bases: for a in [2u64, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37] {
        let mut x = pow(a, d);
        if x == 1 || x == n - 1 {
            continue;
        }
        for _ in 1..s {
            x = mul(x, x);
            if x == n - 1 {
                continue 'bases;
            }
        }
        return false;
    }
    true
}

/// Exact Binomial PMF: `C(n, k) * p^k * (1 - p)^(n - k)`.
pub fn binomial_pmf(n: u64, k: u64, p: &Rational) -> Result<Rational, MathError> {
    if p.is_negative() || *p > Rational::one() {
        return Err(MathError::DomainError(
            "binomial probability p must be between 0 and 1".into(),
        ));
    }
    if k > n {
        return Ok(Rational::zero());
    }
    let c = choose(n, k)?;
    let q = Rational::one() - p.clone();
    if let (Some(fav), Some(tot)) = (p.numer().to_u128(), p.denom().to_u128()) {
        assert!(
            crate::school::stats::check_prob_event(fav, tot, &p.to_ratio(), &q.to_ratio()),
            "binomial_pmf probability event failed proved check"
        );
    }
    let pk = p.pow_i32(i32::try_from(k).map_err(|_| MathError::Overflow("k too large".into()))?)?;
    let qnk = q.pow_i32(i32::try_from(n - k).map_err(|_| MathError::Overflow("n-k too large".into()))?)?;
    Ok(c * pk * qnk)
}

/// Exact Binomial CDF: `P(X <= k)`.
pub fn binomial_cdf(n: u64, k: u64, p: &Rational) -> Result<Rational, MathError> {
    let mut total = Rational::zero();
    for j in 0..=k.min(n) {
        total = total + binomial_pmf(n, j, p)?;
    }
    Ok(total)
}

pub fn mean(data: &[Rational]) -> Result<Rational, MathError> {
    if data.is_empty() {
        return Err(MathError::DomainError("mean requires at least 1 value".into()));
    }
    let mut total = Rational::zero();
    for x in data {
        total = total + x.clone();
    }
    let out = total.checked_div(&Rational::from_i64(data.len() as i64))?;
    let ds: Vec<_> = data.iter().map(Rational::to_ratio).collect();
    assert!(
        crate::school::stats::check_mean(&ds, &out.to_ratio()),
        "mean failed proved check"
    );
    Ok(out)
}

pub fn median(data: &[Rational]) -> Result<Rational, MathError> {
    if data.is_empty() {
        return Err(MathError::DomainError("median requires at least 1 value".into()));
    }
    let mut sorted = data.to_vec();
    sorted.sort();
    let n = sorted.len();
    let out = if n % 2 == 1 {
        sorted[n / 2].clone()
    } else {
        (sorted[n / 2 - 1].clone() + sorted[n / 2].clone()).checked_div(&Rational::from_i64(2))?
    };
    let ss: Vec<_> = sorted.iter().map(Rational::to_ratio).collect();
    assert!(
        crate::school::stats::check_sorted_median(&ss, &out.to_ratio()),
        "median failed proved check"
    );
    Ok(out)
}

/// All modes (values tied for highest frequency > 1, or empty if all values appear once).
pub fn modes(data: &[Rational]) -> Result<Vec<Rational>, MathError> {
    if data.is_empty() {
        return Err(MathError::DomainError("mode requires at least 1 value".into()));
    }
    let mut counts: BTreeMap<Rational, usize> = BTreeMap::new();
    for x in data {
        *counts.entry(x.clone()).or_insert(0) += 1;
    }
    // As the page engine has it: the values that come up most often, from least to greatest, and none when every
    // value comes up as often as the rest. [7] has the mode 7; [1, 1, 2, 2] and [1, 2, 3] have none.
    let max_freq = counts.values().copied().max().unwrap_or(0);
    if counts.len() > 1 && counts.values().all(|f| *f == max_freq) {
        return Ok(Vec::new());
    }
    Ok(counts
        .into_iter()
        .filter(|(_, f)| *f == max_freq)
        .map(|(v, _)| v)
        .collect())
}

/// Exact `(Q1, median, Q3, IQR)` using exclusive-median split (standard K–12 / Florida B.E.S.T.).
pub fn quartiles(data: &[Rational]) -> Result<(Rational, Rational, Rational, Rational), MathError> {
    if data.len() < 2 {
        return Err(MathError::DomainError(
            "quartiles require at least 2 values".into(),
        ));
    }
    let mut sorted = data.to_vec();
    sorted.sort();
    let n = sorted.len();
    let mid = n / 2;
    let lower = &sorted[..mid];
    let upper = if n % 2 == 0 {
        &sorted[mid..]
    } else {
        &sorted[mid + 1..]
    };
    let q1 = median(lower)?;
    let q2 = median(&sorted)?;
    let q3 = median(upper)?;
    let iqr = q3.clone() - q1.clone();
    Ok((q1, q2, q3, iqr))
}

pub fn variance(data: &[Rational], sample: bool) -> Result<Rational, MathError> {
    let min_len = if sample { 2 } else { 1 };
    if data.len() < min_len {
        return Err(MathError::DomainError(format!(
            "variance requires at least {min_len} value(s)"
        )));
    }
    let mu = mean(data)?;
    let mut sq_sum = Rational::zero();
    for x in data {
        let diff = x.clone() - mu.clone();
        sq_sum = sq_sum + diff.clone() * diff;
    }
    let denom = if sample { data.len() - 1 } else { data.len() };
    let out = sq_sum.checked_div(&Rational::from_i64(denom as i64))?;
    let ds: Vec<_> = data.iter().map(Rational::to_ratio).collect();
    assert!(
        crate::school::stats::check_variance(&ds, &mu.to_ratio(), denom as u128, &out.to_ratio()),
        "variance failed proved check"
    );
    Ok(out)
}

/// Exact ordinary least-squares linear regression `(slope, intercept)` over Q.
pub fn linear_regression(xs: &[Rational], ys: &[Rational]) -> Result<(Rational, Rational), MathError> {
    if xs.len() != ys.len() || xs.len() < 2 {
        return Err(MathError::DomainError(
            "linear regression requires matching x and y lists of length >= 2".into(),
        ));
    }
    let mx = mean(xs)?;
    let my = mean(ys)?;
    let mut num = Rational::zero();
    let mut den = Rational::zero();
    for (x, y) in xs.iter().zip(ys.iter()) {
        let dx = x.clone() - mx.clone();
        let dy = y.clone() - my.clone();
        num = num + dx.clone() * dy;
        den = den + dx.clone() * dx;
    }
    if den.is_zero() {
        return Err(MathError::DomainError(
            "linear regression undefined when all x values are identical".into(),
        ));
    }
    let slope = num.checked_div(&den)?;
    let intercept = my.clone() - slope.clone() * mx.clone();
    let xr: Vec<_> = xs.iter().map(Rational::to_ratio).collect();
    let yr: Vec<_> = ys.iter().map(Rational::to_ratio).collect();
    let slr = slope.to_ratio();
    let intr = intercept.to_ratio();
    assert!(
        crate::school::data::check_lsrl(&xr, &yr, &mx.to_ratio(), &my.to_ratio(), &slr, &intr),
        "linear_regression failed proved LSRL check"
    );
    for (x, y) in xs.iter().zip(ys.iter()) {
        let res = y.clone() - (slope.clone() * x.clone() + intercept.clone());
        assert!(
            crate::school::data::check_residual(&x.to_ratio(), &y.to_ratio(), &slr, &intr, &res.to_ratio()),
            "linear_regression residual failed proved check"
        );
    }
    Ok((slope, intercept))
}
