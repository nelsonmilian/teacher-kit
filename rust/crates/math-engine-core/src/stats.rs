use std::collections::BTreeMap;

use num_bigint::BigInt;
use num_traits::{One, ToPrimitive};

use crate::{MathError, Rational};

pub fn factorial(n: u64) -> Result<Rational, MathError> {
    if n > 200 {
        return Err(MathError::Overflow("factorial argument exceeds 200".into()));
    }
    if n <= 34 {
        let mut acc = BigInt::one();
        for k in 2..=n {
            acc *= k;
        }
        let f: u128 = (&acc).try_into().expect("n <= 34 fits u128");
        crate::certified!(
            crate::school::stats::check_factorial(n as u32, f),
            "factorial failed proved check"
        );
        return Rational::new(acc, BigInt::one());
    }
    // Above u128 (35 <= n <= 200): multiply on certified Rational arithmetic so every step
    // passes `fraction::check_product`.
    let mut acc = Rational::one();
    for k in 2..=n {
        acc = acc * Rational::from_i64(k as i64);
    }
    Ok(acc)
}

pub fn arrange(n: u64, k: u64) -> Result<Rational, MathError> {
    if k > n {
        return Ok(Rational::zero());
    }
    if n > 500 {
        return Err(MathError::Overflow("arrange n exceeds 500".into()));
    }
    if n <= 34 {
        let mut acc = BigInt::one();
        for j in 0..k {
            acc *= n - j;
        }
        let fact = |m: u64| -> u128 { (1..=m as u128).product() };
        let fn_ = fact(n);
        let fnk = fact(n - k);
        let fk = fact(k);
        let perm: u128 = (&acc).try_into().expect("perm fits u128");
        let comb = perm / fk;
        crate::certified!(
            crate::school::stats::check_perm_comb(n as u32, k as u32, fn_, fnk, fk, perm, comb),
            "arrange failed proved perm/comb check"
        );
        return Rational::new(acc, BigInt::one());
    }
    let mut acc = Rational::one();
    for j in 0..k {
        acc = acc * Rational::from_i64((n - j) as i64);
    }
    Ok(acc)
}

pub fn choose(n: u64, k: u64) -> Result<Rational, MathError> {
    if k > n {
        return Ok(Rational::zero());
    }
    if n > 500 {
        return Err(MathError::Overflow("choose n exceeds 500".into()));
    }
    let r = k.min(n - k);
    if n <= 34 {
        let mut acc = BigInt::one();
        for j in 1..=r {
            acc = (acc * (n - r + j)) / j;
        }
        let fact = |m: u64| -> u128 { (1..=m as u128).product() };
        let fn_ = fact(n);
        let fnk = fact(n - k);
        let fk = fact(k);
        let comb: u128 = (&acc).try_into().expect("comb fits u128");
        let perm = comb * fk;
        crate::certified!(
            crate::school::stats::check_perm_comb(n as u32, k as u32, fn_, fnk, fk, perm, comb),
            "choose failed proved perm/comb check"
        );
        return Rational::new(acc, BigInt::one());
    }
    let mut acc = Rational::one();
    for j in 1..=r {
        acc = (acc * Rational::from_i64((n - r + j) as i64))
            .checked_div(&Rational::from_i64(j as i64))?;
    }
    Ok(acc)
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
    // The proved check verifies the product of the returned factors equals `orig`. Primality of each
    // factor is not certified here and stays outside the proof.
    let factors_u128: Vec<u128> = out.iter().map(|&f| f as u128).collect();
    crate::certified!(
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
/// Primality has no proved certificate checker here; the parity check that used to sit here certified
/// nothing about primality and is gone. Primality stays outside the proof (see capabilities.tsv).
pub fn is_prime(n: u64) -> bool {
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
        crate::certified!(
            crate::school::stats::check_prob_event(fav, tot, &p.to_ratio(), &q.to_ratio()),
            "binomial_pmf probability event failed proved check"
        );
    } else {
        let pr = p.to_ratio();
        crate::certified!(
            crate::school::order::check_order(
                &Rational::zero().to_ratio(),
                &pr,
                crate::school::order::CmpOp::Le,
            ) && crate::school::order::check_order(
                &pr,
                &Rational::one().to_ratio(),
                crate::school::order::CmpOp::Le,
            ) && crate::school::fraction::check_sum(
                &pr,
                &q.to_ratio(),
                &Rational::one().to_ratio(),
            ),
            "large binomial_pmf probability failed proved bounds/complement check"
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

/// Exact conditional probability `P(A | B) = P(A ∩ B) / P(B)` for `0 < P(B) <= 1` and
/// `0 <= P(A ∩ B) <= P(B)`, certified by `stats::check_cond_prob` (conditional-probability
/// relation only; use `are_independent` to certify independence against `P(A)`).
pub fn cond_prob(p_ab: &Rational, p_b: &Rational) -> Result<Rational, MathError> {
    if *p_b <= Rational::zero() || *p_b > Rational::one() {
        return Err(MathError::DomainError(
            "conditioning probability P(B) must be in (0, 1]".into(),
        ));
    }
    if p_ab.is_negative() || p_ab > p_b {
        return Err(MathError::DomainError(
            "joint probability P(A ∩ B) must lie in [0, P(B)]".into(),
        ));
    }
    let out = p_ab.checked_div(p_b)?;
    // Pass `out` for `p_a` only to verify `out * p_b == p_ab` under valid probability bounds;
    // independence is NOT checked by 2-argument `cond_prob`.
    crate::certified!(
        crate::school::stats::check_cond_prob(
            &out.to_ratio(),
            &p_b.to_ratio(),
            &p_ab.to_ratio(),
            &out.to_ratio(),
            true,
        ),
        "cond_prob failed proved check"
    );
    Ok(out)
}

/// Decide whether events `A` and `B` are independent (`P(A ∩ B) == P(A) * P(B)`) for
/// `P(A) ∈ [0, 1]`, `P(B) ∈ (0, 1]`, and `0 <= P(A ∩ B) <= min(P(A), P(B))`,
/// certifying both `P(A | B)` and non-tautological independence via `stats::check_cond_prob`.
pub fn are_independent(
    p_a: &Rational,
    p_b: &Rational,
    p_ab: &Rational,
) -> Result<bool, MathError> {
    if p_a.is_negative() || *p_a > Rational::one() {
        return Err(MathError::DomainError(
            "probability P(A) must be in [0, 1]".into(),
        ));
    }
    if *p_b <= Rational::zero() || *p_b > Rational::one() {
        return Err(MathError::DomainError(
            "probability P(B) must be in (0, 1]".into(),
        ));
    }
    if p_ab.is_negative() || p_ab > p_a || p_ab > p_b {
        return Err(MathError::DomainError(
            "joint probability P(A ∩ B) must lie in [0, min(P(A), P(B))]".into(),
        ));
    }
    let p_a_given_b = p_ab.checked_div(p_b)?;
    let indep = *p_ab == p_a.clone() * p_b.clone();
    crate::certified!(
        crate::school::stats::check_cond_prob(
            &p_a.to_ratio(),
            &p_b.to_ratio(),
            &p_ab.to_ratio(),
            &p_a_given_b.to_ratio(),
            indep,
        ),
        "are_independent failed proved check_cond_prob check"
    );
    Ok(indep)
}

/// Exact unit rate `num / den` for nonzero `den`, certified by `proportion::check_unit_rate`.
pub fn unit_rate(num: &Rational, den: &Rational) -> Result<Rational, MathError> {
    if den.is_zero() {
        return Err(MathError::DivisionByZero);
    }
    let out = num.checked_div(den)?;
    crate::certified!(
        crate::school::proportion::check_unit_rate(
            &num.to_ratio(),
            &den.to_ratio(),
            &out.to_ratio(),
        ),
        "unit_rate failed proved check"
    );
    Ok(out)
}

/// Solve proportion `a / b = c / d` for `d = (b * c) / a` (`a != 0`, `b != 0`, `c != 0`),
/// certified by `proportion::check_proportion`.
pub fn proportion(a: &Rational, b: &Rational, c: &Rational) -> Result<Rational, MathError> {
    if a.is_zero() || b.is_zero() || c.is_zero() {
        return Err(MathError::DomainError(
            "proportion requires nonzero a, b, and c".into(),
        ));
    }
    let d = (b.clone() * c.clone()).checked_div(a)?;
    crate::certified!(
        crate::school::proportion::check_proportion(
            &a.to_ratio(),
            &b.to_ratio(),
            &c.to_ratio(),
            &d.to_ratio(),
        ),
        "proportion failed proved check"
    );
    Ok(d)
}

/// Exact relative frequency `count / total` (`total > 0`, `count <= total`),
/// certified by `stats::check_relative_freq`.
pub fn relative_freq(count: u64, total: u64) -> Result<Rational, MathError> {
    if total == 0 || count > total {
        return Err(MathError::DomainError(
            "relative_freq requires total > 0 and count <= total".into(),
        ));
    }
    let out = Rational::new(BigInt::from(count), BigInt::from(total))?;
    crate::certified!(
        crate::school::stats::check_relative_freq(count as u128, total as u128, &out.to_ratio()),
        "relative_freq failed proved check"
    );
    Ok(out)
}

/// Equal-width histogram bin counts on `[min_val, max_val]` with positive bin width `step`.
/// Every value must lie in `[min_val, max_val]`, and `(max_val - min_val) / step` must be a
/// positive integer `ticks <= 1024`. Certified by `data::check_histogram` (per-value disjoint
/// bin membership + exact per-bin counts + axis scale & conservation), alongside `check_plot_axis`
/// and `check_bin_counts`.
pub fn histogram(
    data: &[Rational],
    min_val: &Rational,
    max_val: &Rational,
    step: &Rational,
) -> Result<Vec<u128>, MathError> {
    if *step <= Rational::zero() || max_val <= min_val {
        return Err(MathError::DomainError(
            "histogram requires step > 0 and max_val > min_val".into(),
        ));
    }
    let span = max_val.clone() - min_val.clone();
    let ticks_rat = span.checked_div(step)?;
    let ticks = if ticks_rat.is_integer() {
        ticks_rat
            .numer()
            .to_usize()
            .filter(|&k| k >= 1 && k <= 1024)
            .ok_or_else(|| MathError::DomainError("histogram requires 1 to 1024 bins".into()))?
    } else {
        return Err(MathError::DomainError(
            "histogram range (max - min) must be an exact positive integer multiple of step".into(),
        ));
    };
    let mut bins = vec![0u128; ticks];
    let mut bin_of = Vec::with_capacity(data.len());
    for x in data {
        if x < min_val || x > max_val {
            return Err(MathError::DomainError(
                "histogram value lies outside [min, max]".into(),
            ));
        }
        let offset = (x.clone() - min_val.clone()).checked_div(step)?;
        let idx = offset.floor().to_usize().unwrap_or(0).min(ticks - 1);
        bins[idx] += 1;
        bin_of.push(idx as u128);
    }
    let vals_r: Vec<_> = data.iter().map(Rational::to_ratio).collect();
    let min_r = min_val.to_ratio();
    let max_r = max_val.to_ratio();
    let step_r = step.to_ratio();
    crate::certified!(
        crate::school::data::check_plot_axis(&min_r, &max_r, &step_r, ticks as u128, &vals_r),
        "histogram axis failed proved plot_axis check"
    );
    crate::certified!(
        crate::school::data::check_bin_counts(&bins, data.len() as u128),
        "histogram bin counts failed proved check"
    );
    crate::certified!(
        crate::school::data::check_histogram(&min_r, &max_r, &step_r, &vals_r, &bin_of, &bins),
        "histogram failed proved per-value bin membership & count check"
    );
    Ok(bins)
}

/// Exact total of finite group counts, certified by `numeration::check_count_sum`.
pub fn count_groups(groups: &[u128]) -> Result<u128, MathError> {
    let mut total = 0u128;
    for &g in groups {
        total = total
            .checked_add(g)
            .ok_or_else(|| MathError::Overflow("count_groups overflow".into()))?;
    }
    crate::certified!(
        crate::school::numeration::check_count_sum(groups, total),
        "count_groups failed proved check"
    );
    Ok(total)
}

/// Exact equal-share partition `total / parts` (`parts > 0`), certified by `numeration::check_partition`.
pub fn equal_share(total: &Rational, parts: u128) -> Result<Rational, MathError> {
    if parts == 0 {
        return Err(MathError::DivisionByZero);
    }
    let share = total.checked_div(&Rational::new(BigInt::from(parts), BigInt::one())?)?;
    crate::certified!(
        crate::school::numeration::check_partition(&total.to_ratio(), parts, &share.to_ratio()),
        "equal_share failed proved partition check"
    );
    Ok(share)
}

/// Exact 0-based arithmetic sequence term `a_n = a0 + n*d` and partial sum `S_n = (n+1)*(a0 + a_n)/2`.
pub fn arith_seq(a0: &Rational, d: &Rational, n: u32) -> Result<(Rational, Rational), MathError> {
    let n_rat = Rational::from_i64(i64::from(n));
    let term = a0.clone() + n_rat.clone() * d.clone();
    let n_plus_one = Rational::from_i64(i64::from(n) + 1);
    let sum = (n_plus_one * (a0.clone() + term.clone())).checked_div(&Rational::from_i64(2))?;
    crate::certified!(
        crate::school::series::check_arith_seq(
            &a0.to_ratio(),
            &d.to_ratio(),
            n,
            &term.to_ratio(),
            &sum.to_ratio(),
        ),
        "arith_seq failed proved check"
    );
    Ok((term, sum))
}

/// Exact 0-based geometric sequence term `a_n = a0 * r^n` and partial sum `S_n = Σ_{k=0..n} a0 * r^k`
/// (`n <= 256`).
pub fn geom_seq(a0: &Rational, r: &Rational, n: u32) -> Result<(Rational, Rational), MathError> {
    if n > 256 {
        return Err(MathError::Overflow("geom_seq index n exceeds 256".into()));
    }
    let rn = r.pow_i32(n as i32)?;
    let term = a0.clone() * rn.clone();
    let sum = if *r == Rational::one() {
        Rational::from_i64(i64::from(n) + 1) * a0.clone()
    } else {
        let rn1 = rn * r.clone();
        (a0.clone() * (Rational::one() - rn1)).checked_div(&(Rational::one() - r.clone()))?
    };
    crate::certified!(
        crate::school::series::check_geom_seq(
            &a0.to_ratio(),
            &r.to_ratio(),
            n,
            &term.to_ratio(),
            &sum.to_ratio(),
        ),
        "geom_seq failed proved check"
    );
    Ok((term, sum))
}

/// Sample-proportion estimate, confidence interval `[p_hat - margin, p_hat + margin]`,
/// and scaled population estimate `(sample_k / sample_n) * pop_size`.
pub fn sample_inference(
    sample_k: u128,
    sample_n: u128,
    pop_size: u128,
    margin: &Rational,
) -> Result<(Rational, Rational, Rational, Rational), MathError> {
    if sample_n == 0 || sample_k > sample_n {
        return Err(MathError::DomainError(
            "sample_inference requires sample_n > 0 and sample_k <= sample_n".into(),
        ));
    }
    if margin.is_negative() {
        return Err(MathError::DomainError(
            "sample_inference requires margin >= 0".into(),
        ));
    }
    let p_hat = Rational::new(BigInt::from(sample_k), BigInt::from(sample_n))?;
    let lo = p_hat.clone() - margin.clone();
    let hi = p_hat.clone() + margin.clone();
    let pop_est = p_hat.clone() * Rational::new(BigInt::from(pop_size), BigInt::one())?;
    crate::certified!(
        crate::school::data::check_sample_inference(
            sample_k,
            sample_n,
            pop_size,
            &p_hat.to_ratio(),
            &margin.to_ratio(),
            &lo.to_ratio(),
            &hi.to_ratio(),
            &pop_est.to_ratio(),
        ),
        "sample_inference failed proved check"
    );
    Ok((p_hat, lo, hi, pop_est))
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
    crate::certified!(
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
    crate::certified!(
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
    quartiles_with_mode(data, false)
}

/// Exact `(Q1, median, Q3, IQR)` supporting both exclusive (`inclusive = false`) and inclusive
/// (`inclusive = true`) quartile conventions, certified by `school::stats::check_quartiles`.
pub fn quartiles_with_mode(
    data: &[Rational],
    inclusive: bool,
) -> Result<(Rational, Rational, Rational, Rational), MathError> {
    if data.len() < 2 {
        return Err(MathError::DomainError(
            "quartiles require at least 2 values".into(),
        ));
    }
    let mut sorted = data.to_vec();
    sorted.sort();
    let n = sorted.len();
    let half = if inclusive { n - n / 2 } else { n / 2 };
    let lower = &sorted[..half];
    let upper = &sorted[n - half..];
    let q1 = median(lower)?;
    let q2 = median(&sorted)?;
    let q3 = median(upper)?;
    let iqr = q3.clone() - q1.clone();
    let ss: Vec<_> = sorted.iter().map(Rational::to_ratio).collect();
    crate::certified!(
        crate::school::stats::check_quartiles(
            &ss,
            inclusive,
            &q1.to_ratio(),
            &q2.to_ratio(),
            &q3.to_ratio(),
            &iqr.to_ratio(),
        ),
        "quartiles failed proved check"
    );
    Ok((q1, q2, q3, iqr))
}

/// Exact mean absolute deviation `mean(|x_i - mean(data)|)`, certified by `school::stats::check_mad`.
pub fn mad(data: &[Rational]) -> Result<Rational, MathError> {
    if data.is_empty() {
        return Err(MathError::DomainError("mad requires at least 1 value".into()));
    }
    let avg = mean(data)?;
    let mut total = Rational::zero();
    for x in data {
        total = total + (x.clone() - avg.clone()).abs();
    }
    let out = total.checked_div(&Rational::from_i64(data.len() as i64))?;
    let ds: Vec<_> = data.iter().map(Rational::to_ratio).collect();
    crate::certified!(
        crate::school::stats::check_mad(&ds, &avg.to_ratio(), &out.to_ratio()),
        "mad failed proved check"
    );
    Ok(out)
}

/// Deterministic portable SplitMix64 generator for reproducible K-8 sampling and simulation
/// (produces bit-identical sequences on native 64-bit targets and wasm32).
fn splitmix64_next(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9e3779b97f4a7c15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
    z ^ (z >> 31)
}

/// Unbiased uniform index in `0..bound` using rejection sampling on SplitMix64.
fn uniform_below(state: &mut u64, bound: u64) -> u64 {
    let threshold = bound.wrapping_neg() % bound;
    loop {
        let r = splitmix64_next(state);
        if r >= threshold {
            return r % bound;
        }
    }
}

/// Deterministic seeded sampling of `count` indices from `0..pool_len` (`1..=10_000`).
/// When `replace` is false, draws without replacement via partial Fisher-Yates shuffle.
/// When `replace` is true, draws independently with replacement.
pub fn sample_indices(
    pool_len: usize,
    count: usize,
    seed: u64,
    replace: bool,
) -> Result<Vec<usize>, MathError> {
    if pool_len == 0 || pool_len > 10_000 {
        return Err(MathError::DomainError(
            "sampling requires a nonempty pool of at most 10000 items".into(),
        ));
    }
    if count == 0 || count > 10_000 {
        return Err(MathError::DomainError(
            "sampling requires between 1 and 10000 draws".into(),
        ));
    }
    if !replace && count > pool_len {
        return Err(MathError::DomainError(format!(
            "cannot sample {count} items without replacement from a pool of {pool_len}"
        )));
    }
    let mut state = seed;
    if replace {
        let mut out = Vec::with_capacity(count);
        for _ in 0..count {
            out.push(uniform_below(&mut state, pool_len as u64) as usize);
        }
        return Ok(out);
    }
    let mut pool: Vec<usize> = (0..pool_len).collect();
    for i in 0..count {
        let offset = uniform_below(&mut state, (pool_len - i) as u64) as usize;
        pool.swap(i, i + offset);
    }
    pool.truncate(count);
    Ok(pool)
}

/// Exact simple interest `(interest, amount)` where `interest = principal * rate * time`
/// and `amount = principal + interest`, certified by `school::series::check_simple_interest`.
pub fn simple_interest(
    principal: &Rational,
    rate: &Rational,
    time: &Rational,
) -> Result<(Rational, Rational), MathError> {
    if principal.is_negative() || rate.is_negative() || time.is_negative() {
        return Err(MathError::DomainError(
            "simple_interest requires non-negative principal, rate, and time".into(),
        ));
    }
    let interest = principal.clone() * rate.clone() * time.clone();
    let amount = principal.clone() + interest.clone();
    crate::certified!(
        crate::school::series::check_simple_interest(
            &principal.to_ratio(),
            &rate.to_ratio(),
            &time.to_ratio(),
            &interest.to_ratio(),
            &amount.to_ratio(),
        ),
        "simple_interest failed proved check"
    );
    Ok((interest, amount))
}

/// Exact compound interest `(interest, amount)` where `amount = principal * (1 + rate / compounds_per_year)^periods`
/// (`principal >= 0`, `compounds_per_year >= 1`, `1 + rate / compounds_per_year > 0`, `periods <= 256`),
/// certified by `school::series::check_compound_interest`.
pub fn compound_interest(
    principal: &Rational,
    rate: &Rational,
    compounds_per_year: u32,
    periods: u32,
) -> Result<(Rational, Rational), MathError> {
    if principal.is_negative() {
        return Err(MathError::DomainError(
            "compound_interest requires non-negative principal".into(),
        ));
    }
    if compounds_per_year == 0 {
        return Err(MathError::DomainError(
            "compound_interest requires compounds_per_year >= 1".into(),
        ));
    }
    if periods > 256 {
        return Err(MathError::Overflow(
            "compound_interest periods exceed 256".into(),
        ));
    }
    let per_period_rate = rate.checked_div(&Rational::from_i64(i64::from(compounds_per_year)))?;
    let factor = Rational::one() + per_period_rate;
    if factor <= Rational::zero() {
        return Err(MathError::DomainError(
            "compound_interest growth factor (1 + rate/n) must be positive".into(),
        ));
    }
    let growth = factor.pow_i32(periods as i32)?;
    let amount = principal.clone() * growth;
    let interest = amount.clone() - principal.clone();
    crate::certified!(
        crate::school::series::check_compound_interest(
            &principal.to_ratio(),
            &factor.to_ratio(),
            periods,
            &amount.to_ratio(),
        ),
        "compound_interest failed proved check"
    );
    Ok((interest, amount))
}

/// Exact check-register running balance starting from `opening` with signed `transactions`
/// (deposits positive, withdrawals negative). Every step uses certified Rational addition.
pub fn register_balance(opening: &Rational, transactions: &[Rational]) -> Result<Rational, MathError> {
    if transactions.len() > 10_000 {
        return Err(MathError::DomainError(
            "register_balance supports at most 10000 transactions".into(),
        ));
    }
    let mut balance = opening.clone();
    for tx in transactions {
        balance = balance + tx.clone();
    }
    Ok(balance)
}

/// Exact two-way contingency table of nonnegative integer counts with proved totals and frequencies.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TwoWayTable {
    pub rows: Vec<Vec<u128>>,
    pub row_totals: Vec<u128>,
    pub col_totals: Vec<u128>,
    pub grand_total: u128,
}

impl TwoWayTable {
    pub fn new(rows: Vec<Vec<u128>>) -> Result<Self, MathError> {
        if rows.is_empty() || rows.len() > 64 {
            return Err(MathError::DomainError(
                "TwoWay table requires 1 to 64 rows".into(),
            ));
        }
        let ncols = rows[0].len();
        if ncols == 0 || ncols > 64 {
            return Err(MathError::DomainError(
                "TwoWay table requires 1 to 64 columns".into(),
            ));
        }
        let mut row_totals = Vec::with_capacity(rows.len());
        let mut col_totals = vec![0u128; ncols];
        for row in &rows {
            if row.len() != ncols {
                return Err(MathError::DomainError(
                    "TwoWay table rows must all have the same length".into(),
                ));
            }
            let rtot = count_groups(row)?;
            row_totals.push(rtot);
            for (c, &val) in row.iter().enumerate() {
                col_totals[c] = col_totals[c]
                    .checked_add(val)
                    .ok_or_else(|| MathError::Overflow("TwoWay column total overflow".into()))?;
            }
        }
        for c in 0..ncols {
            let col_slice: Vec<u128> = rows.iter().map(|r| r[c]).collect();
            let check_ctot = count_groups(&col_slice)?;
            if check_ctot != col_totals[c] {
                return Err(MathError::DomainError("TwoWay column sum mismatch".into()));
            }
        }
        let grand_total = count_groups(&row_totals)?;
        let col_grand = count_groups(&col_totals)?;
        if grand_total == 0 || grand_total != col_grand {
            return Err(MathError::DomainError(
                "TwoWay table must have a positive grand total".into(),
            ));
        }
        Ok(Self {
            rows,
            row_totals,
            col_totals,
            grand_total,
        })
    }

    /// Joint, row-conditional, and column-conditional relative frequencies for `(r, c)`,
    /// certified by `school::stats::check_two_way_cell`.
    pub fn cell_freqs(&self, r: usize, c: usize) -> Result<(Rational, Rational, Rational), MathError> {
        if r >= self.rows.len() || c >= self.col_totals.len() {
            return Err(MathError::DomainError(
                "TwoWay cell index out of bounds".into(),
            ));
        }
        let cell = self.rows[r][c];
        let row_tot = self.row_totals[r];
        let col_tot = self.col_totals[c];
        if row_tot == 0 {
            return Err(MathError::DivisionByZero);
        }
        if col_tot == 0 {
            return Err(MathError::DivisionByZero);
        }
        let joint = Rational::new(BigInt::from(cell), BigInt::from(self.grand_total))?;
        let row_cond = Rational::new(BigInt::from(cell), BigInt::from(row_tot))?;
        let col_cond = Rational::new(BigInt::from(cell), BigInt::from(col_tot))?;
        crate::certified!(
            crate::school::stats::check_two_way_cell(
                cell,
                row_tot,
                col_tot,
                self.grand_total,
                &joint.to_ratio(),
                &row_cond.to_ratio(),
                &col_cond.to_ratio(),
            ),
            "TwoWay cell_freqs failed proved check_two_way_cell check"
        );
        Ok((joint, row_cond, col_cond))
    }

    pub fn joint(&self, r: usize, c: usize) -> Result<Rational, MathError> {
        if r >= self.rows.len() || c >= self.col_totals.len() {
            return Err(MathError::DomainError("TwoWay cell index out of bounds".into()));
        }
        if self.row_totals[r] > 0 && self.col_totals[c] > 0 {
            Ok(self.cell_freqs(r, c)?.0)
        } else {
            relative_freq(self.rows[r][c] as u64, self.grand_total as u64)
        }
    }

    pub fn row_cond(&self, r: usize, c: usize) -> Result<Rational, MathError> {
        if r >= self.rows.len() || c >= self.col_totals.len() {
            return Err(MathError::DomainError("TwoWay cell index out of bounds".into()));
        }
        if self.row_totals[r] == 0 {
            return Err(MathError::DivisionByZero);
        }
        if self.col_totals[c] > 0 {
            Ok(self.cell_freqs(r, c)?.1)
        } else {
            relative_freq(self.rows[r][c] as u64, self.row_totals[r] as u64)
        }
    }

    pub fn col_cond(&self, r: usize, c: usize) -> Result<Rational, MathError> {
        if r >= self.rows.len() || c >= self.col_totals.len() {
            return Err(MathError::DomainError("TwoWay cell index out of bounds".into()));
        }
        if self.col_totals[c] == 0 {
            return Err(MathError::DivisionByZero);
        }
        if self.row_totals[r] > 0 {
            Ok(self.cell_freqs(r, c)?.2)
        } else {
            relative_freq(self.rows[r][c] as u64, self.col_totals[c] as u64)
        }
    }

    pub fn row_marginal(&self, r: usize) -> Result<Rational, MathError> {
        if r >= self.row_totals.len() {
            return Err(MathError::DomainError("TwoWay row index out of bounds".into()));
        }
        let out = Rational::new(BigInt::from(self.row_totals[r]), BigInt::from(self.grand_total))?;
        crate::certified!(
            crate::school::stats::check_relative_freq(self.row_totals[r], self.grand_total, &out.to_ratio()),
            "TwoWay row_marginal failed proved check"
        );
        Ok(out)
    }

    pub fn col_marginal(&self, c: usize) -> Result<Rational, MathError> {
        if c >= self.col_totals.len() {
            return Err(MathError::DomainError("TwoWay column index out of bounds".into()));
        }
        let out = Rational::new(BigInt::from(self.col_totals[c]), BigInt::from(self.grand_total))?;
        crate::certified!(
            crate::school::stats::check_relative_freq(self.col_totals[c], self.grand_total, &out.to_ratio()),
            "TwoWay col_marginal failed proved check"
        );
        Ok(out)
    }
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
    crate::certified!(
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
    crate::certified!(
        crate::school::data::check_lsrl(&xr, &yr, &mx.to_ratio(), &my.to_ratio(), &slr, &intr),
        "linear_regression failed proved LSRL check"
    );
    for (x, y) in xs.iter().zip(ys.iter()) {
        let res = y.clone() - (slope.clone() * x.clone() + intercept.clone());
        crate::certified!(
            crate::school::data::check_residual(&x.to_ratio(), &y.to_ratio(), &slr, &intr, &res.to_ratio()),
            "linear_regression residual failed proved check"
        );
    }
    Ok((slope, intercept))
}
