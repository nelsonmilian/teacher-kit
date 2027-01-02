//! Independent Sturm root certificate and checker.
//!
//! Untrusted search emits a `SturmRootWitness` containing:
//! - the original polynomial `P`,
//! - its normalized square-free part `S` plus `G` and `Q'` proving `P = G * S` and `P' = G * Q'`,
//! - Bezout cofactors `U, V` proving `U * S + V * S' = 1` (square-freeness without trusting GCD),
//! - the full Sturm chain and positive-scaled signed-remainder steps,
//! - a certified global bound `B` matching the Sturm sign variations at `-∞` and `+∞`,
//! - ordered disjoint isolating intervals covering every real root and none in any gap or tail.
//!
//! Only `check_sturm_witness` constructs `SturmCertifiedRoots`, and only after replaying every
//! identity and Sturm count check.
use std::cmp::Ordering;

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, Zero};
use serde::{Deserialize, Serialize};

use crate::certificate::{
    de_bounded_poly, de_bounded_poly_vec, de_bounded_rational, de_bounded_vec, Certifiable,
    CertificateError, Certified, CERT_SCHEMA_VERSION,
};
use crate::{MathError, Poly, Rational, RealRoot, Value};

pub const STURM_FAMILY: &str = "algebraic_roots.sturm.v1";
pub const STURM_CHECKER: &str = "check_sturm_roots";
pub const MAX_CERT_DEGREE: usize = 16;
pub const MAX_CERT_BITS: u64 = 16_384;
pub const MAX_STURM_CHAIN_LEN: usize = MAX_CERT_DEGREE + 1;
pub const MAX_STURM_STEPS_LEN: usize = MAX_CERT_DEGREE;
pub const MAX_STURM_INTERVALS_LEN: usize = MAX_CERT_DEGREE;

/// Zero-sized capability token constructible only inside `sturm_cert` after full replay.
pub(crate) struct VerifiedSturmToken(());

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum RootBracket {
    Exact {
        #[serde(deserialize_with = "de_bounded_rational")]
        point: Rational,
    },
    Open {
        #[serde(deserialize_with = "de_bounded_rational")]
        low: Rational,
        #[serde(deserialize_with = "de_bounded_rational")]
        high: Rational,
    },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SturmStep {
    #[serde(deserialize_with = "de_bounded_poly")]
    pub quotient: Poly,
    #[serde(deserialize_with = "de_bounded_rational")]
    pub scale: Rational,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SturmRootWitness {
    #[serde(deserialize_with = "de_bounded_poly")]
    pub poly: Poly,
    #[serde(deserialize_with = "de_bounded_poly")]
    pub sqfree: Poly,
    #[serde(deserialize_with = "de_bounded_poly")]
    pub gcd_poly: Poly,
    #[serde(deserialize_with = "de_bounded_poly")]
    pub deriv_quotient: Poly,
    #[serde(deserialize_with = "de_bounded_poly")]
    pub bezout_u: Poly,
    #[serde(deserialize_with = "de_bounded_poly")]
    pub bezout_v: Poly,
    #[serde(deserialize_with = "de_bounded_poly_vec::<MAX_STURM_CHAIN_LEN, _>")]
    pub sturm_chain: Vec<Poly>,
    #[serde(deserialize_with = "de_bounded_vec::<SturmStep, MAX_STURM_STEPS_LEN, _>")]
    pub sturm_steps: Vec<SturmStep>,
    #[serde(deserialize_with = "de_bounded_rational")]
    pub bound: Rational,
    pub total_roots: usize,
    #[serde(deserialize_with = "de_bounded_vec::<RootBracket, MAX_STURM_INTERVALS_LEN, _>")]
    pub intervals: Vec<RootBracket>,
}

/// Immutable certified real root set backed by an accepted `SturmRootWitness`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SturmCertifiedRoots {
    poly: Poly,
    sqfree: Poly,
    total_roots: usize,
    intervals: Vec<RootBracket>,
    roots: Vec<Value>,
}

impl SturmCertifiedRoots {
    pub fn poly(&self) -> &Poly {
        &self.poly
    }

    pub fn sqfree(&self) -> &Poly {
        &self.sqfree
    }

    pub fn total_roots(&self) -> usize {
        self.total_roots
    }

    pub fn intervals(&self) -> &[RootBracket] {
        &self.intervals
    }

    pub fn roots(&self) -> &[Value] {
        &self.roots
    }
}

pub type SturmRootCertificate = Certified<SturmRootWitness>;

impl Certifiable for SturmRootWitness {
    const FAMILY: &'static str = STURM_FAMILY;
    const VERSION: u32 = CERT_SCHEMA_VERSION;
    const CHECKER: &'static str = STURM_CHECKER;
    type Value = SturmCertifiedRoots;

    fn verify(&self) -> Result<Self::Value, CertificateError> {
        check_sturm_witness(self)
    }
}

fn fail(msg: impl Into<String>) -> CertificateError {
    CertificateError::CheckFailed(msg.into())
}

fn is_pos(q: &Rational) -> bool {
    !q.is_zero() && !q.is_negative()
}

fn check_rat_bits(q: &Rational, label: &str) -> Result<(), CertificateError> {
    if q.bits() > MAX_CERT_BITS {
        return Err(fail(format!("{label} exceeds maximum bit size ({MAX_CERT_BITS})")));
    }
    Ok(())
}

fn check_canonical_poly(p: &Poly, expected_var: char, label: &str) -> Result<(), CertificateError> {
    if p.coeffs.last().is_some_and(Rational::is_zero) {
        return Err(fail(format!("{label} polynomial is not canonical (has trailing zero coefficient)")));
    }
    if !p.is_zero() && p.var != expected_var {
        return Err(fail(format!("{label} polynomial variable '{}' does not match expected '{expected_var}'", p.var)));
    }
    for c in &p.coeffs {
        check_rat_bits(c, label)?;
    }
    Ok(())
}

fn check_ord(a: &Rational, b: &Rational, expected: Ordering, label: &str) -> Result<bool, CertificateError> {
    let ok = a.cmp(b) == expected;
    if ok {
        crate::certified!(
            crate::school::order::check_ordering(&a.to_ratio(), &b.to_ratio(), expected),
            "sturm certificate ordering failed proved check"
        );
    }
    if !ok {
        let _ = label;
    }
    Ok(ok)
}

fn variations(signs: &[bool]) -> usize {
    signs.windows(2).filter(|w| w[0] != w[1]).count()
}

fn sturm_variations(chain: &[Poly], x: &Rational) -> usize {
    let mut prev = None;
    let mut changes = 0usize;
    for term in chain {
        let v = term.eval(x);
        if v.is_zero() {
            continue;
        }
        let neg = v.is_negative();
        changes += usize::from(prev.is_some_and(|s| s != neg));
        prev = Some(neg);
    }
    changes
}

fn infinity_variations(chain: &[Poly]) -> Result<(usize, usize), CertificateError> {
    let mut neg_signs = Vec::with_capacity(chain.len());
    let mut pos_signs = Vec::with_capacity(chain.len());
    for term in chain {
        let deg = term.degree().ok_or_else(|| fail("Sturm chain contains zero polynomial"))?;
        let lead_neg = term.leading().ok_or_else(|| fail("Sturm chain contains zero polynomial"))?.is_negative();
        pos_signs.push(lead_neg);
        neg_signs.push(if deg % 2 == 1 { !lead_neg } else { lead_neg });
    }
    Ok((variations(&neg_signs), variations(&pos_signs)))
}

fn sturm_open_count(chain: &[Poly], a: &Rational, b: &Rational) -> Option<usize> {
    let va = sturm_variations(chain, a);
    let vb = sturm_variations(chain, b);
    let end_b = usize::from(chain[0].eval(b).is_zero());
    va.checked_sub(vb + end_b)
}

fn check_sturm_chain_and_bezout(
    sqfree: &Poly,
    bezout_u: &Poly,
    bezout_v: &Poly,
    sturm_chain: &[Poly],
    sturm_steps: &[SturmStep],
    var: char,
) -> Result<(usize, usize), CertificateError> {
    let sq_deg = sqfree
        .degree()
        .filter(|&d| (1..=MAX_CERT_DEGREE).contains(&d))
        .ok_or_else(|| fail("square-free polynomial degree out of certified bounds"))?;
    let sq_lead = sqfree.leading().ok_or_else(|| fail("square-free polynomial cannot be zero"))?;
    if !is_pos(sq_lead) {
        return Err(fail("square-free polynomial must have strictly positive leading coefficient"));
    }

    let sq_deriv = sqfree.derivative();
    // (SF3) U * S + V * S' == 1 certifies square-freeness without trusting GCD.
    let lhs_u = bezout_u.mul(sqfree).map_err(|e| fail(e.to_string()))?;
    let lhs_v = bezout_v.mul(&sq_deriv).map_err(|e| fail(e.to_string()))?;
    let bezout_sum = lhs_u.add(&lhs_v).map_err(|e| fail(e.to_string()))?;
    let one_poly = Poly::constant(var, Rational::one());
    if !Poly::check_poly_equal(&bezout_sum, &one_poly) {
        return Err(fail("square-free Bezout identity U*S + V*S' = 1 failed"));
    }

    if sturm_chain.len() < 2 || sturm_chain.len() > sq_deg + 1 {
        return Err(fail("Sturm chain length out of certified bounds"));
    }
    if sturm_steps.len() + 2 != sturm_chain.len() {
        return Err(fail("Sturm step count does not match Sturm chain length"));
    }

    // (ST1) Chain starts with S and S'.
    if !Poly::check_poly_equal(&sturm_chain[0], sqfree) {
        return Err(fail("Sturm chain[0] does not match square-free polynomial"));
    }
    if !Poly::check_poly_equal(&sturm_chain[1], &sq_deriv) {
        return Err(fail("Sturm chain[1] does not match derivative of square-free polynomial"));
    }

    // (ST2) Signed remainder recurrence with strictly positive scale and strict degree drop.
    for (i, step) in sturm_steps.iter().enumerate() {
        check_rat_bits(&step.scale, "sturm_step.scale")?;
        if !is_pos(&step.scale) {
            return Err(fail("Sturm step scale must be strictly positive"));
        }
        let p_prev = &sturm_chain[i];
        let p_curr = &sturm_chain[i + 1];
        let p_next = &sturm_chain[i + 2];
        if p_next.is_zero() || p_next.degree() >= p_curr.degree() {
            return Err(fail("Sturm chain degree must strictly decrease"));
        }
        let q_times_curr = step.quotient.mul(p_curr).map_err(|e| fail(e.to_string()))?;
        let scaled_next = p_next.scale(&step.scale);
        let reconstructed = q_times_curr.sub(&scaled_next).map_err(|e| fail(e.to_string()))?;
        if !Poly::check_poly_equal(&reconstructed, p_prev) {
            return Err(fail("Sturm signed remainder recurrence failed"));
        }
    }

    // (ST3) Chain terminates at a nonzero constant.
    let last = sturm_chain.last().ok_or_else(|| fail("Sturm chain is empty"))?;
    if last.degree() != Some(0) || last.leading().is_none_or(Rational::is_zero) {
        return Err(fail("Sturm chain must terminate at a nonzero constant"));
    }

    infinity_variations(sturm_chain)
}

/// Independent checker for a complete Sturm real-root isolation witness.
pub fn check_sturm_witness(w: &SturmRootWitness) -> Result<SturmCertifiedRoots, CertificateError> {
    let var = if w.poly.is_zero() {
        return Err(fail("polynomial cannot be zero"));
    } else {
        w.poly.var
    };

    // 1. Canonical polynomials & bit bounds.
    check_canonical_poly(&w.poly, var, "poly")?;
    check_canonical_poly(&w.sqfree, var, "sqfree")?;
    check_canonical_poly(&w.gcd_poly, var, "gcd_poly")?;
    check_canonical_poly(&w.deriv_quotient, var, "deriv_quotient")?;
    check_canonical_poly(&w.bezout_u, var, "bezout_u")?;
    check_canonical_poly(&w.bezout_v, var, "bezout_v")?;
    for p in &w.sturm_chain {
        check_canonical_poly(p, var, "sturm_chain")?;
    }
    for s in &w.sturm_steps {
        check_canonical_poly(&s.quotient, var, "sturm_step.quotient")?;
    }

    let poly_deg = w
        .poly
        .degree()
        .filter(|&d| (1..=MAX_CERT_DEGREE).contains(&d))
        .ok_or_else(|| fail(format!("polynomial degree must be between 1 and {MAX_CERT_DEGREE}")))?;
    let sq_deg = w
        .sqfree
        .degree()
        .filter(|&d| (1..=poly_deg).contains(&d))
        .ok_or_else(|| fail("square-free polynomial degree out of bounds"))?;
    let _ = sq_deg;
    check_rat_bits(&w.bound, "bound")?;
    if !is_pos(&w.bound) {
        return Err(fail("global bound must be strictly positive"));
    }

    // 2. Square-free reduction identities (zero GCD trusted).
    // (SF1) G * S == P
    let gs = w.gcd_poly.mul(&w.sqfree).map_err(|e| fail(e.to_string()))?;
    if !Poly::check_poly_equal(&gs, &w.poly) {
        return Err(fail("square-free product identity P = G * S failed"));
    }
    // (SF2) G * Q' == P'
    let gqp = w.gcd_poly.mul(&w.deriv_quotient).map_err(|e| fail(e.to_string()))?;
    if !Poly::check_poly_equal(&gqp, &w.poly.derivative()) {
        return Err(fail("square-free derivative divisibility P' = G * Q' failed"));
    }

    // 3. Bezout identity (SF3) + Sturm chain (ST1, ST2, ST3).
    let (v_neg_inf, v_pos_inf) = check_sturm_chain_and_bezout(
        &w.sqfree,
        &w.bezout_u,
        &w.bezout_v,
        &w.sturm_chain,
        &w.sturm_steps,
        var,
    )?;

    // 4. Infinity variations & global bound [-B, B].
    let total = v_neg_inf
        .checked_sub(v_pos_inf)
        .ok_or_else(|| fail("Sturm variations at -∞ are less than at +∞"))?;
    if w.total_roots != total {
        return Err(fail("total_roots does not match Sturm infinity variation difference"));
    }
    let neg_b = -w.bound.clone();
    let p0 = &w.sturm_chain[0];
    if p0.eval(&neg_b).is_zero()
        || p0.eval(&w.bound).is_zero()
        || w.poly.eval(&neg_b).is_zero()
        || w.poly.eval(&w.bound).is_zero()
    {
        return Err(fail("global bound endpoints cannot be roots of the polynomial"));
    }
    if sturm_variations(&w.sturm_chain, &neg_b) != v_neg_inf
        || sturm_variations(&w.sturm_chain, &w.bound) != v_pos_inf
    {
        return Err(fail("global bound does not match infinity Sturm variations"));
    }

    // 5. Brackets, disjointness, uniqueness, and total coverage.
    if w.intervals.len() != total {
        return Err(fail("interval count does not match Sturm root count"));
    }
    let mut bounds: Vec<(Rational, Rational, bool)> = Vec::with_capacity(w.intervals.len());
    for br in &w.intervals {
        match br {
            RootBracket::Exact { point } => {
                check_rat_bits(point, "interval.point")?;
                if !check_ord(&neg_b, point, Ordering::Less, "bound < point")?
                    || !check_ord(point, &w.bound, Ordering::Less, "point < bound")?
                {
                    return Err(fail("exact root lies outside certified global bound"));
                }
                if !p0.eval(point).is_zero() || !w.poly.eval(point).is_zero() {
                    return Err(fail("exact root point does not evaluate to zero"));
                }
                bounds.push((point.clone(), point.clone(), true));
            }
            RootBracket::Open { low, high } => {
                check_rat_bits(low, "interval.low")?;
                check_rat_bits(high, "interval.high")?;
                if !check_ord(low, high, Ordering::Less, "low < high")? {
                    return Err(fail("open isolating interval must satisfy low < high"));
                }
                if low < &neg_b || high > &w.bound {
                    return Err(fail("open isolating interval lies outside certified global bound"));
                }
                // Opposite nonzero endpoint signs are checked on square-free S (`sturm_chain[0]`),
                // never on original P (`w.poly`) which may not change sign at even-multiplicity roots.
                let fl = p0.eval(low);
                let fr = p0.eval(high);
                if fl.is_zero()
                    || fr.is_zero()
                    || w.poly.eval(low).is_zero()
                    || w.poly.eval(high).is_zero()
                {
                    return Err(fail("open isolating interval endpoint cannot be a root"));
                }
                let zero = Rational::zero();
                let opp = (check_ord(&fl, &zero, Ordering::Less, "S(low) < 0")?
                    && check_ord(&fr, &zero, Ordering::Greater, "S(high) > 0")?)
                    || (check_ord(&fl, &zero, Ordering::Greater, "S(low) > 0")?
                        && check_ord(&fr, &zero, Ordering::Less, "S(high) < 0")?);
                if !opp {
                    return Err(fail("open isolating interval endpoints must have opposite signs on square-free S"));
                }
                if sturm_open_count(&w.sturm_chain, low, high) != Some(1) {
                    return Err(fail("open isolating interval does not contain strictly one root"));
                }
                bounds.push((low.clone(), high.clone(), false));
            }
        }
    }

    for pair in bounds.windows(2) {
        let (_l1, r1, exact1) = &pair[0];
        let (l2, _r2, exact2) = &pair[1];
        if r1 > l2 || ((*exact1 || *exact2) && r1 == l2) {
            return Err(fail("isolating intervals are not disjoint and strictly ordered"));
        }
        if r1 < l2 && sturm_open_count(&w.sturm_chain, r1, l2) != Some(0) {
            return Err(fail("gap between isolating intervals contains a root"));
        }
    }

    if bounds.is_empty() {
        if sturm_open_count(&w.sturm_chain, &neg_b, &w.bound) != Some(0) {
            return Err(fail("outer interval contains uncertified roots"));
        }
    } else {
        let first_lo = &bounds[0].0;
        let last_hi = &bounds[bounds.len() - 1].1;
        if &neg_b < first_lo && sturm_open_count(&w.sturm_chain, &neg_b, first_lo) != Some(0) {
            return Err(fail("lower tail contains an uncertified root"));
        }
        if last_hi < &w.bound && sturm_open_count(&w.sturm_chain, last_hi, &w.bound) != Some(0) {
            return Err(fail("upper tail contains an uncertified root"));
        }
    }

    // 6. Construct immutable certified values.
    crate::certify::passed(STURM_CHECKER);
    let sqfree_x = Poly::new('x', w.sqfree.coeffs.clone());
    let mut roots = Vec::with_capacity(w.intervals.len());
    for br in &w.intervals {
        match br {
            RootBracket::Exact { point } => roots.push(Value::Rational(point.clone())),
            RootBracket::Open { low, high } => roots.push(Value::RealRoot(Box::new(
                RealRoot::from_verified_sturm(
                    VerifiedSturmToken(()),
                    sqfree_x.clone(),
                    low.clone(),
                    high.clone(),
                ),
            ))),
        }
    }

    Ok(SturmCertifiedRoots {
        poly: w.poly.clone(),
        sqfree: w.sqfree.clone(),
        total_roots: total,
        intervals: w.intervals.clone(),
        roots,
    })
}

fn check_search_poly_bits(p: &Poly) -> Result<(), MathError> {
    if p.coeffs.iter().any(|c| c.bits() > MAX_CERT_BITS) {
        return Err(MathError::DomainError(format!(
            "Sturm certificate polynomial exceeds maximum bit size ({MAX_CERT_BITS})."
        )));
    }
    Ok(())
}

/// Extended Euclidean algorithm over `Q[x]`, returning `(g, u, v)` with `u * a + v * b == g`.
fn poly_ext_gcd(a: &Poly, b: &Poly) -> Result<(Poly, Poly, Poly), MathError> {
    let var = a.var;
    let mut old_r = a.clone();
    let mut r = b.clone();
    let mut old_s = Poly::constant(var, Rational::one());
    let mut s = Poly::zero(var);
    let mut old_t = Poly::zero(var);
    let mut t = Poly::constant(var, Rational::one());
    while !r.is_zero() {
        let (q, rem) = old_r.div_rem(&r)?;
        let next_s = old_s.sub(&q.mul(&s)?)?;
        let next_t = old_t.sub(&q.mul(&t)?)?;
        check_search_poly_bits(&rem)?;
        check_search_poly_bits(&next_s)?;
        check_search_poly_bits(&next_t)?;
        old_r = r;
        r = rem;
        old_s = s;
        s = next_s;
        old_t = t;
        t = next_t;
    }
    Ok((old_r, old_s, old_t))
}

fn build_sturm_chain_and_steps(sqfree: &Poly) -> Result<(Vec<Poly>, Vec<SturmStep>), MathError> {
    let mut chain = vec![sqfree.clone(), sqfree.derivative()];
    let mut steps = Vec::new();
    while chain.last().and_then(Poly::degree).is_some_and(|d| d > 0) {
        let n = chain.len();
        let (q, rem) = chain[n - 2].div_rem(&chain[n - 1])?;
        if rem.is_zero() {
            return Err(MathError::DomainError(
                "Sturm sequence terminated prematurely; polynomial is not square-free.".into(),
            ));
        }
        let neg_rem = rem.neg();
        let scale = neg_rem.leading().expect("nonzero remainder").abs();
        let inv = Rational::one().checked_div(&scale)?;
        let next = neg_rem.scale(&inv);
        check_search_poly_bits(&q)?;
        check_search_poly_bits(&next)?;
        if scale.bits() > MAX_CERT_BITS {
            return Err(MathError::DomainError(format!(
                "Sturm step scale exceeds maximum bit size ({MAX_CERT_BITS})."
            )));
        }
        steps.push(SturmStep { quotient: q, scale });
        chain.push(next);
    }
    Ok((chain, steps))
}

fn build_bezout_and_sturm(
    sqfree: &Poly,
) -> Result<(Poly, Poly, Vec<Poly>, Vec<SturmStep>), MathError> {
    let deriv = sqfree.derivative();
    let (g, u, v) = poly_ext_gcd(sqfree, &deriv)?;
    if g.degree() != Some(0) {
        return Err(MathError::DomainError(
            "Polynomial is not square-free: gcd(S, S') is non-constant.".into(),
        ));
    }
    let g_const = g.leading().cloned().unwrap_or_else(Rational::zero);
    if g_const.is_zero() {
        return Err(MathError::DomainError("Polynomial is not square-free.".into()));
    }
    let inv = Rational::one().checked_div(&g_const)?;
    let bezout_u = u.scale(&inv);
    let bezout_v = v.scale(&inv);
    check_search_poly_bits(&bezout_u)?;
    check_search_poly_bits(&bezout_v)?;
    let (chain, steps) = build_sturm_chain_and_steps(sqfree)?;
    Ok((bezout_u, bezout_v, chain, steps))
}

/// Independently verify a single `RealRoot` isolating interval `(low, high)` for `poly` in `'x'`.
pub fn verify_single_root(
    poly: &Poly,
    low: &Rational,
    high: &Rational,
) -> Result<(), CertificateError> {
    check_canonical_poly(poly, 'x', "real_root.poly")?;
    if poly.is_zero() || poly.var != 'x' {
        return Err(fail("RealRoot polynomial must be non-constant in 'x'"));
    }
    let deg = poly
        .degree()
        .filter(|&d| (1..=MAX_CERT_DEGREE).contains(&d))
        .ok_or_else(|| fail(format!("RealRoot polynomial degree must be between 1 and {MAX_CERT_DEGREE}")))?;
    let _ = deg;
    if !poly.leading().is_some_and(is_pos) {
        return Err(fail("RealRoot polynomial must have strictly positive leading coefficient"));
    }
    check_rat_bits(low, "real_root.low")?;
    check_rat_bits(high, "real_root.high")?;
    if !check_ord(low, high, Ordering::Less, "low < high")? {
        return Err(fail("open isolating interval must satisfy low < high"));
    }
    let (u, v, chain, steps) = build_bezout_and_sturm(poly).map_err(|e| fail(e.to_string()))?;
    check_sturm_chain_and_bezout(poly, &u, &v, &chain, &steps, 'x')?;
    let fl = poly.eval(low);
    let fr = poly.eval(high);
    if fl.is_zero() || fr.is_zero() {
        return Err(fail("open isolating interval endpoint cannot be a root"));
    }
    let zero = Rational::zero();
    let opp = (check_ord(&fl, &zero, Ordering::Less, "f(low) < 0")?
        && check_ord(&fr, &zero, Ordering::Greater, "f(high) > 0")?)
        || (check_ord(&fl, &zero, Ordering::Greater, "f(low) > 0")?
            && check_ord(&fr, &zero, Ordering::Less, "f(high) < 0")?);
    if !opp {
        return Err(fail("open isolating interval endpoints must have opposite signs"));
    }
    if sturm_open_count(&chain, low, high) != Some(1) {
        return Err(fail("open isolating interval does not contain strictly one root"));
    }
    Ok(())
}

/// Normalize `sq` to primitive integer coefficients with positive leading coefficient,
/// returning `(normalized, scale_applied)` such that `normalized == sq * scale_applied`.
fn normalize_sqfree_in_var(sq: &Poly, var: char) -> Result<(Poly, Rational), MathError> {
    let mut l = BigInt::one();
    let mut g = BigInt::zero();
    for c in &sq.coeffs {
        l = l.lcm(c.denom());
        g = g.gcd(&c.numer().abs());
    }
    if g.is_zero() {
        return Err(MathError::DomainError("Cannot normalize a zero polynomial.".into()));
    }
    let mut scale = Rational::new(l, g)?;
    if sq.leading().is_some_and(Rational::is_negative) {
        scale = -scale;
    }
    let coeffs = sq.coeffs.iter().map(|c| c.clone() * scale.clone()).collect();
    let out = Poly::new(var, coeffs);
    check_search_poly_bits(&out)?;
    Ok((out, scale))
}

fn isolate_brackets_in_chain(
    chain: &[Poly],
    a: &Rational,
    b: &Rational,
) -> Result<Vec<(Rational, Rational)>, MathError> {
    let p0 = &chain[0];
    let mut out = Vec::new();
    let root = |x: &Rational| p0.eval(x).is_zero();
    if root(a) {
        out.push((a.clone(), a.clone()));
    }
    if a == b {
        return Ok(out);
    }
    if root(b) {
        out.push((b.clone(), b.clone()));
    }
    let mut stack = vec![(
        a.clone(),
        b.clone(),
        sturm_open_count(chain, a, b).ok_or_else(|| {
            MathError::DomainError("Could not separate all the real roots within the work limit.".into())
        })?,
    )];
    let mut steps = 0usize;
    let two = Rational::from_i64(2);
    while let Some((l, r, n)) = stack.pop() {
        if n == 0 {
            continue;
        }
        if n == 1 && !root(&l) && !root(&r) {
            out.push((l, r));
            continue;
        }
        steps += 1;
        if steps > 512 {
            return Err(MathError::DomainError(
                "Could not separate all the real roots within the work limit.".into(),
            ));
        }
        let mid = (l.clone() + r.clone()).checked_div(&two)?;
        let left = sturm_open_count(chain, &l, &mid).ok_or_else(|| {
            MathError::DomainError("Could not separate all the real roots within the work limit.".into())
        })?;
        let right = sturm_open_count(chain, &mid, &r).ok_or_else(|| {
            MathError::DomainError("Could not separate all the real roots within the work limit.".into())
        })?;
        if root(&mid) {
            out.push((mid.clone(), mid.clone()));
        }
        stack.push((mid.clone(), r, right));
        stack.push((l, mid, left));
    }
    Ok(out)
}

/// Untrusted search: build a complete Sturm witness for `poly` and verify it through
/// `Certified::check` before returning.
pub fn certify_real_roots(poly: &Poly) -> Result<SturmRootCertificate, MathError> {
    let deg = match poly.degree() {
        Some(d) if (1..=MAX_CERT_DEGREE).contains(&d) => d,
        Some(d) if d > MAX_CERT_DEGREE => {
            return Err(MathError::DomainError(
                "Cannot certify completeness of real roots above degree 16.".into(),
            ));
        }
        _ => {
            return Err(MathError::DomainError(
                "An algebraic root requires a non-constant polynomial.".into(),
            ));
        }
    };
    let _ = deg;
    if poly.coeffs.last().is_some_and(Rational::is_zero) {
        return Err(MathError::DomainError(
            "Polynomial is not canonical (has trailing zero coefficient).".into(),
        ));
    }
    check_search_poly_bits(poly)?;
    let var = poly.var;

    let g_monic = poly.gcd(&poly.derivative())?;
    let s_raw = poly.div_rem(&g_monic)?.0;
    let (sqfree, scale_applied) = normalize_sqfree_in_var(&s_raw, var)?;
    let inv_scale = Rational::one().checked_div(&scale_applied)?;
    let gcd_poly = g_monic.scale(&inv_scale);
    let deriv_quotient = poly.derivative().div_rem(&gcd_poly)?.0;
    check_search_poly_bits(&gcd_poly)?;
    check_search_poly_bits(&deriv_quotient)?;

    let (bezout_u, bezout_v, chain, steps) = build_bezout_and_sturm(&sqfree)?;
    let (v_neg_inf, v_pos_inf) = infinity_variations(&chain)?;
    let total_roots = v_neg_inf.checked_sub(v_pos_inf).ok_or_else(|| {
        MathError::DomainError("Could not certify completeness: invalid Sturm variation counts.".into())
    })?;

    // Find an integer global bound B >= 1 strictly beyond all roots.
    let lead = sqfree.leading().ok_or_else(|| {
        MathError::DomainError("Square-free polynomial cannot be zero.".into())
    })?;
    let cauchy = sqfree
        .coeffs
        .iter()
        .map(Rational::abs)
        .max()
        .unwrap_or_else(Rational::zero)
        .checked_div(lead)?
        + Rational::one();
    let mut b_int = cauchy.ceil();
    if b_int < BigInt::from(1) {
        b_int = BigInt::from(1);
    }
    let mut bound = Rational::new(b_int, BigInt::from(1))?;
    let mut ok_bound = false;
    for _ in 0..16 {
        let neg_b = -bound.clone();
        if !sqfree.eval(&neg_b).is_zero()
            && !sqfree.eval(&bound).is_zero()
            && sturm_variations(&chain, &neg_b) == v_neg_inf
            && sturm_variations(&chain, &bound) == v_pos_inf
        {
            ok_bound = true;
            break;
        }
        bound = bound * Rational::from_i64(2);
    }
    if !ok_bound {
        return Err(MathError::DomainError(
            "Cannot certify Cauchy bound for complete real root isolation.".into(),
        ));
    }

    let neg_b = -bound.clone();
    let mut brackets = isolate_brackets_in_chain(&chain, &neg_b, &bound)?;

    // Tighten open brackets to integer endpoints (unit width when possible).
    let one = BigInt::from(1);
    let two = BigInt::from(2);
    for (l, r) in &mut brackets {
        if l == r {
            continue;
        }
        let neg_l = sqfree.eval(l).is_negative();
        while l.floor() + &one < r.ceil() {
            let lo_i = l.floor() + &one;
            let hi_i = r.ceil() - &one;
            let mut mid_i = (&lo_i + &hi_i) / &two;
            if mid_i < lo_i {
                mid_i = lo_i;
            } else if mid_i > hi_i {
                mid_i = hi_i;
            }
            let mid = Rational::new(mid_i, one.clone())?;
            let fm = sqfree.eval(&mid);
            if fm.is_zero() {
                *l = mid.clone();
                *r = mid;
                break;
            }
            if fm.is_negative() == neg_l {
                *l = mid;
            } else {
                *r = mid;
            }
        }
        if l < r && l.floor() + &one == r.ceil() {
            let lo_snap = Rational::new(l.floor(), one.clone())?;
            let hi_snap = Rational::new(r.ceil(), one.clone())?;
            if &lo_snap < l || &hi_snap > r {
                let flo = sqfree.eval(&lo_snap);
                let fhi = sqfree.eval(&hi_snap);
                if !flo.is_zero()
                    && !fhi.is_zero()
                    && flo.is_negative() != fhi.is_negative()
                    && sturm_open_count(&chain, &lo_snap, &hi_snap) == Some(1)
                {
                    *l = lo_snap;
                    *r = hi_snap;
                }
            }
        }
    }
    brackets.sort();

    let intervals = brackets
        .into_iter()
        .map(|(l, r)| {
            if l == r {
                RootBracket::Exact { point: l }
            } else {
                RootBracket::Open { low: l, high: r }
            }
        })
        .collect();

    let witness = SturmRootWitness {
        poly: poly.clone(),
        sqfree,
        gcd_poly,
        deriv_quotient,
        bezout_u,
        bezout_v,
        sturm_chain: chain,
        sturm_steps: steps,
        bound,
        total_roots,
        intervals,
    };
    Certified::check(witness).map_err(MathError::from)
}
