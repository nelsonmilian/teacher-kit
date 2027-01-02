//! Exact univariate solving for elementary expressions involving exp, ln, and sqrt,
//! bounded interval zeros, and domain-certified global extrema.
//! Every solution set is proved complete over the original domain without sampling
//! or assuming variables are positive.
use crate::analysis::{at, binary, slope, variable};
use crate::classroom::number;
use crate::DslError;
use math_engine_core::roots::signs;
use math_engine_core::{approx, solve_poly, symbols, Algebraic, Exact, Quotient, Rational as Q, Terms, Value};
use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, ToPrimitive};
use std::cmp::Ordering;
use std::collections::{BTreeMap, BTreeSet};
use crate::helpers::bad;
use crate::helpers::has_var;

type Result<T> = std::result::Result<T, DslError>;

const MAX_DEPTH: usize = 32;
const MAX_ATOM_DEG: usize = 8;
const MAX_POWER: u32 = 16;

fn unsupported() -> DslError {
    bad("Cannot solve this elementary expression with a complete exact proof.")
}

enum SolveResult {
    Roots(Vec<Value>),
    Identity,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum AtomTag {
    Exp,
    Ln,
}

#[derive(Clone)]
struct CollectedAtoms {
    exps: Vec<Algebraic>,
    lns: Vec<Algebraic>,
    sqrts: Vec<Algebraic>,
}

impl CollectedAtoms {
    fn new() -> Self {
        Self {
            exps: Vec::new(),
            lns: Vec::new(),
            sqrts: Vec::new(),
        }
    }

    fn kind_count(&self) -> usize {
        usize::from(!self.exps.is_empty())
            + usize::from(!self.lns.is_empty())
            + usize::from(!self.sqrts.is_empty())
    }
}

fn is_const_alg(a: &Algebraic) -> bool {
    a.top.degree() == 0 && a.bottom.degree() == 0
}

fn alg_const(a: &Algebraic) -> Result<Exact> {
    if !is_const_alg(a) {
        return Err(unsupported());
    }
    Ok(a.top.leading().div(&a.bottom.leading())?)
}

fn strip_excluded(mut a: Algebraic) -> Algebraic {
    a.excluded.clear();
    a
}

fn alg_exact(x: Exact) -> Algebraic {
    Algebraic::polynomial(Terms::number(x))
}

fn alg_zero() -> Algebraic {
    Algebraic::polynomial(Terms::default())
}

fn alg_one() -> Algebraic {
    alg_exact(Exact::rational(Q::one()))
}

fn alg_is_zero(a: &Algebraic) -> bool {
    a.top.count() == 0
}

fn eval_const(v: &Value) -> Result<Exact> {
    let val = if v.is_real_number() {
        v.clone()
    } else {
        at(v, &number(0))?
    };
    if !val.is_real_number() {
        return Err(unsupported());
    }
    Ok(Exact::from_value(&val)?)
}

fn small_int(v: &Value) -> Option<i32> {
    v.as_rational()
        .filter(|q| q.is_integer())
        .and_then(|q| q.numer().to_i32())
        .filter(|n| n.unsigned_abs() <= MAX_POWER)
}

/// Convert a purely rational/algebraic subexpression (no exp/ln/sqrt in `var`)
/// into an `Algebraic` with `excluded` cleared for internal manipulation.
/// Original domain exclusions are always verified separately on the untouched tree.
fn to_algebraic(v: &Value, var: char, depth: usize) -> Result<Algebraic> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    if !has_var(v, var)? {
        return Ok(alg_exact(eval_const(v)?));
    }
    match v {
        Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) => {
            Ok(strip_excluded(Algebraic::from_value(v)?))
        }
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [a]) => to_algebraic(a, var, depth + 1),
            ("neg", [a]) => Ok(to_algebraic(a, var, depth + 1)?.neg()),
            (op @ ("+" | "-" | "*" | "/"), [a, b]) => {
                let x = to_algebraic(a, var, depth + 1)?;
                let y = to_algebraic(b, var, depth + 1)?;
                Ok(strip_excluded(x.combine(op, y)?))
            }
            ("^", [a, exp]) => {
                let k = small_int(exp).ok_or_else(unsupported)?;
                let x = to_algebraic(a, var, depth + 1)?;
                Ok(strip_excluded(x.pow(k)?))
            }
            _ => Err(unsupported()),
        },
        _ => Err(unsupported()),
    }
}

fn collect_atoms(v: &Value, var: char, out: &mut CollectedAtoms, depth: usize) -> Result<()> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    if !has_var(v, var)? {
        let _ = eval_const(v)?;
        return Ok(());
    }
    match v {
        Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) => Ok(()),
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [a]) => collect_atoms(a, var, out, depth + 1),
            ("neg", [a]) => collect_atoms(a, var, out, depth + 1),
            ("+" | "-" | "*" | "/", [a, b]) => {
                collect_atoms(a, var, out, depth + 1)?;
                collect_atoms(b, var, out, depth + 1)
            }
            ("^", [base, exp]) => {
                if let Some(q) = exp.as_rational() {
                    if q.is_integer() {
                        if small_int(exp).is_none() {
                            return Err(unsupported());
                        }
                        return collect_atoms(base, var, out, depth + 1);
                    }
                    if q.denom() == &BigInt::from(2)
                        && q.numer().to_i32().is_some_and(|n| n.unsigned_abs() <= 15)
                    {
                        let u = to_algebraic(base, var, depth + 1)?;
                        if !is_const_alg(&u) {
                            out.sqrts.push(u);
                        }
                        return Ok(());
                    }
                    return Err(unsupported());
                }
                if !has_var(base, var)? {
                    let b = eval_const(base)?;
                    if !b.sign()?.is_gt() {
                        return Err(unsupported());
                    }
                    let ln_b = b.ln()?;
                    let u = to_algebraic(exp, var, depth + 1)?;
                    if !ln_b.is_zero() && !is_const_alg(&u) {
                        let scaled = strip_excluded(u.combine("*", alg_exact(ln_b))?);
                        out.exps.push(scaled);
                    }
                    return Ok(());
                }
                Err(unsupported())
            }
            ("exp", [a]) => {
                let u = to_algebraic(a, var, depth + 1)?;
                if !is_const_alg(&u) {
                    out.exps.push(u);
                }
                Ok(())
            }
            ("ln", [a]) => {
                let u = to_algebraic(a, var, depth + 1)?;
                if !is_const_alg(&u) {
                    out.lns.push(u);
                }
                Ok(())
            }
            ("log", [a, base]) => {
                if has_var(base, var)? {
                    return Err(unsupported());
                }
                let b = eval_const(base)?;
                if !b.sign()?.is_gt() || b.ln()?.is_zero() {
                    return Err(bad("A logarithm requires a positive base other than one."));
                }
                let u = to_algebraic(a, var, depth + 1)?;
                if !is_const_alg(&u) {
                    out.lns.push(u);
                }
                Ok(())
            }
            ("sqrt", [a]) => {
                let u = to_algebraic(a, var, depth + 1)?;
                if !is_const_alg(&u) {
                    out.sqrts.push(u);
                }
                Ok(())
            }
            _ => Err(unsupported()),
        },
        _ => Err(unsupported()),
    }
}

/// Sort real numbers in strictly ascending order and remove exact duplicates.
fn sort_dedup_real(mut values: Vec<Value>) -> Result<Vec<Value>> {
    for i in 1..values.len() {
        let mut j = i;
        while j > 0 && approx::compare(&values[j - 1], &values[j])?.is_gt() {
            values.swap(j - 1, j);
            j -= 1;
        }
    }
    let mut out: Vec<Value> = Vec::with_capacity(values.len());
    for v in values {
        let duplicate = match out.last() {
            Some(prev) => approx::compare(prev, &v)?.is_eq(),
            None => false,
        };
        if !duplicate {
            out.push(v);
        }
    }
    Ok(out)
}

/// Solve `p(var) = 0` completely over the reals for a univariate `Terms` polynomial.
fn solve_terms_zero(p: &Terms, var: char) -> Result<SolveResult> {
    if p.variables().iter().any(|&c| c != var) {
        return Err(unsupported());
    }
    if p.count() == 0 {
        return Ok(SolveResult::Identity);
    }
    let deg = p.degree();
    if deg == 0 {
        return Ok(if p.leading().sign()?.is_eq() {
            SolveResult::Identity
        } else {
            SolveResult::Roots(Vec::new())
        });
    }
    if let Some((sparse, _)) = p.proportional()? {
        let poly = sparse.univariate(var)?;
        let roots = solve_poly(&poly, false)?;
        return Ok(SolveResult::Roots(sort_dedup_real(roots)?));
    }
    if deg <= 2 {
        let (roots, _) = p.zeros(var, false)?;
        return Ok(SolveResult::Roots(sort_dedup_real(roots)?));
    }
    // Single-power binomial a * x^k + c = 0 (including monomial a * x^k = 0).
    let lead = p.coefficient(&var.to_string().repeat(deg));
    let constant = p.coefficient("");
    let expected = Terms::variable(var)
        .pow(deg as u32)?
        .mul(&Terms::number(lead.clone()))?
        .add(&Terms::number(constant.clone()))?;
    if p.add(&expected.neg())?.count() == 0 && deg <= 32 {
        let rhs = constant.neg().div(&lead)?;
        let roots = match rhs.sign()? {
            Ordering::Equal => vec![number(0)],
            Ordering::Less if deg % 2 == 0 => Vec::new(),
            Ordering::Less => vec![rhs.root(deg as u32)?.into_value()],
            Ordering::Greater if deg % 2 == 1 => vec![rhs.root(deg as u32)?.into_value()],
            Ordering::Greater => {
                let r = rhs.root(deg as u32)?;
                vec![r.neg().into_value(), r.into_value()]
            }
        };
        return Ok(SolveResult::Roots(sort_dedup_real(roots)?));
    }
    Err(unsupported())
}

// ---------- Polynomial & Rational Algebra in One Transcendental Atom Z ----------

#[derive(Clone, PartialEq, Eq)]
struct AtomPoly {
    terms: BTreeMap<usize, Terms>,
}

impl AtomPoly {
    fn zero() -> Self {
        Self {
            terms: BTreeMap::new(),
        }
    }

    fn one() -> Self {
        Self::from_terms(Terms::number(Exact::rational(Q::one())))
    }

    fn from_terms(t: Terms) -> Self {
        let mut terms = BTreeMap::new();
        if t.count() > 0 {
            terms.insert(0, t);
        }
        Self { terms }
    }

    fn atom_power(k: usize, coeff: Exact) -> Result<Self> {
        if k > MAX_ATOM_DEG {
            return Err(unsupported());
        }
        let mut terms = BTreeMap::new();
        if !coeff.is_zero() {
            terms.insert(k, Terms::number(coeff));
        }
        Ok(Self { terms })
    }

    fn is_zero(&self) -> bool {
        self.terms.is_empty()
    }

    fn min_degree(&self) -> usize {
        self.terms.keys().next().copied().unwrap_or(0)
    }

    fn shift_down(&self, shift: usize) -> Self {
        if shift == 0 {
            return self.clone();
        }
        Self {
            terms: self
                .terms
                .iter()
                .map(|(&k, t)| (k - shift, t.clone()))
                .collect(),
        }
    }

    fn neg(&self) -> Self {
        Self {
            terms: self.terms.iter().map(|(&k, t)| (k, t.neg())).collect(),
        }
    }

    fn add(&self, other: &Self) -> Result<Self> {
        let mut terms = self.terms.clone();
        for (&k, t) in &other.terms {
            let sum = match terms.remove(&k) {
                Some(old) => old.add(t)?,
                None => t.clone(),
            };
            if sum.count() > 0 {
                terms.insert(k, sum);
            }
        }
        Ok(Self { terms })
    }

    fn mul(&self, other: &Self) -> Result<Self> {
        if self.is_zero() || other.is_zero() {
            return Ok(Self::zero());
        }
        let mut terms = BTreeMap::<usize, Terms>::new();
        for (&i, a) in &self.terms {
            for (&j, b) in &other.terms {
                let k = i + j;
                if k > MAX_ATOM_DEG {
                    return Err(unsupported());
                }
                let prod = a.mul(b)?;
                if prod.count() == 0 {
                    continue;
                }
                let sum = match terms.remove(&k) {
                    Some(old) => old.add(&prod)?,
                    None => prod,
                };
                if sum.count() > 0 {
                    terms.insert(k, sum);
                }
            }
        }
        Ok(Self { terms })
    }

    fn pow(&self, mut n: u32) -> Result<Self> {
        if n > MAX_ATOM_DEG as u32 {
            return Err(unsupported());
        }
        let mut acc = Self::one();
        let mut base = self.clone();
        while n > 0 {
            if n & 1 == 1 {
                acc = acc.mul(&base)?;
            }
            n >>= 1;
            if n > 0 {
                base = base.mul(&base)?;
            }
        }
        Ok(acc)
    }
}

#[derive(Clone)]
struct AtomRat {
    num: AtomPoly,
    den: AtomPoly,
}

impl AtomRat {
    fn from_algebraic(a: Algebraic) -> Self {
        Self {
            num: AtomPoly::from_terms(a.top),
            den: AtomPoly::from_terms(a.bottom),
        }
    }

    fn from_exact(x: Exact) -> Self {
        Self::from_algebraic(alg_exact(x))
    }

    fn reduce(self) -> Result<Self> {
        if self.den.is_zero() {
            return Err(math_engine_core::MathError::DivisionByZero.into());
        }
        if self.num.is_zero() {
            return Ok(Self {
                num: AtomPoly::zero(),
                den: AtomPoly::one(),
            });
        }
        if self.num == self.den {
            return Ok(Self {
                num: AtomPoly::one(),
                den: AtomPoly::one(),
            });
        }
        let shift = self.num.min_degree().min(self.den.min_degree());
        Ok(Self {
            num: self.num.shift_down(shift),
            den: self.den.shift_down(shift),
        })
    }

    fn neg(self) -> Self {
        Self {
            num: self.num.neg(),
            den: self.den,
        }
    }

    fn add(self, other: Self) -> Result<Self> {
        if self.den == other.den {
            return Self {
                num: self.num.add(&other.num)?,
                den: self.den,
            }
            .reduce();
        }
        let num = self.num.mul(&other.den)?.add(&other.num.mul(&self.den)?)?;
        let den = self.den.mul(&other.den)?;
        Self { num, den }.reduce()
    }

    fn sub(self, other: Self) -> Result<Self> {
        self.add(other.neg())
    }

    fn mul(mut self, mut other: Self) -> Result<Self> {
        if self.num == other.den && !self.num.is_zero() {
            self.num = AtomPoly::one();
            other.den = AtomPoly::one();
        }
        if other.num == self.den && !other.num.is_zero() {
            other.num = AtomPoly::one();
            self.den = AtomPoly::one();
        }
        let num = self.num.mul(&other.num)?;
        let den = self.den.mul(&other.den)?;
        Self { num, den }.reduce()
    }

    fn div(self, other: Self) -> Result<Self> {
        if other.num.is_zero() {
            return Err(math_engine_core::MathError::DivisionByZero.into());
        }
        self.mul(Self {
            num: other.den,
            den: other.num,
        })
    }

    fn pow(self, k: i32) -> Result<Self> {
        if k == 0 {
            if self.num.is_zero() {
                return Err(bad("0 to the power 0 has no value."));
            }
            return Ok(Self {
                num: AtomPoly::one(),
                den: AtomPoly::one(),
            });
        }
        let (num, den) = if k < 0 {
            if self.num.is_zero() {
                return Err(math_engine_core::MathError::DivisionByZero.into());
            }
            (self.den, self.num)
        } else {
            (self.num, self.den)
        };
        let n = k.unsigned_abs();
        Self {
            num: num.pow(n)?,
            den: den.pow(n)?,
        }
        .reduce()
    }
}

// ---------- Unifying Exp / Ln / Sqrt Atoms ----------

struct ExpBasis {
    base: Algebraic,
    split_const: bool,
}

fn exact_small_rational(x: Exact) -> Option<Q> {
    let Value::Rational(q) = x.into_value() else {
        return None;
    };
    if q.abs().numer() <= &BigInt::from(8) && q.denom() <= &BigInt::from(4) {
        Some(q)
    } else {
        None
    }
}

fn unify_exp_atoms(exps: &[Algebraic]) -> Result<ExpBasis> {
    if exps.is_empty() {
        return Err(unsupported());
    }
    // Mode 1: split constant term c from polynomial exponents (exp(w + c) = exp(c) * exp(w)).
    if exps.iter().all(|u| u.bottom.degree() == 0) {
        let mut parts: Vec<(Exact, Terms)> = Vec::with_capacity(exps.len());
        let mut ok = true;
        for u in exps {
            let scale = u.bottom.leading();
            let norm = u.top.mul(&Terms::number(Exact::rational(Q::one()).div(&scale)?))?;
            let c = norm.coefficient("");
            let Ok(exp_c) = c.exp() else {
                ok = false;
                break;
            };
            let w = norm.add(&Terms::number(c.neg()))?;
            if w.count() == 0 {
                ok = false;
                break;
            }
            parts.push((exp_c, w));
        }
        if ok {
            let w0 = &parts[0].1;
            let mut ratios = Vec::with_capacity(parts.len());
            let mut common_den = BigInt::one();
            for (_, wi) in &parts {
                let ratio = wi.leading().div(&w0.leading())?;
                let check = w0.mul(&Terms::number(ratio.clone()))?;
                if wi.add(&check.neg())?.count() != 0 {
                    ok = false;
                    break;
                }
                let Some(q) = exact_small_rational(ratio) else {
                    ok = false;
                    break;
                };
                common_den = common_den.lcm(q.denom());
                if common_den > BigInt::from(8) {
                    ok = false;
                    break;
                }
                ratios.push(q);
            }
            if ok {
                let d = Q::new(common_den, BigInt::one())?;
                if ratios.iter().all(|q| {
                    let scaled = q.clone() * d.clone();
                    scaled.is_integer()
                        && scaled.numer().to_i32().is_some_and(|n| n.unsigned_abs() <= MAX_ATOM_DEG as u32)
                }) {
                    let base = strip_excluded(
                        Algebraic::polynomial(w0.clone()).combine("/", alg_exact(Exact::rational(d)))?,
                    );
                    return Ok(ExpBasis {
                        base,
                        split_const: true,
                    });
                }
            }
        }
    }

    // Mode 2: keep exponents whole (supports rational exponents like 1/x or irrational shifts).
    let v0 = &exps[0];
    let mut ratios = Vec::with_capacity(exps.len());
    let mut common_den = BigInt::one();
    for ui in exps {
        let q_alg = strip_excluded(ui.clone().combine("/", v0.clone())?);
        let ratio = alg_const(&q_alg)?;
        let q = exact_small_rational(ratio).ok_or_else(unsupported)?;
        common_den = common_den.lcm(q.denom());
        if common_den > BigInt::from(8) {
            return Err(unsupported());
        }
        ratios.push(q);
    }
    let d = Q::new(common_den, BigInt::one())?;
    for q in &ratios {
        let scaled = q.clone() * d.clone();
        if !scaled.is_integer()
            || !scaled
                .numer()
                .to_i32()
                .is_some_and(|n| n.unsigned_abs() <= MAX_ATOM_DEG as u32)
        {
            return Err(unsupported());
        }
    }
    let base = strip_excluded(v0.clone().combine("/", alg_exact(Exact::rational(d)))?);
    Ok(ExpBasis {
        base,
        split_const: false,
    })
}

fn exp_to_atom_rat(u: &Algebraic, basis: &ExpBasis) -> Result<AtomRat> {
    if is_const_alg(u) {
        return Ok(AtomRat::from_exact(alg_const(u)?.exp()?));
    }
    let (coeff, ratio_alg) = if basis.split_const {
        let scale = u.bottom.leading();
        let norm = u.top.mul(&Terms::number(Exact::rational(Q::one()).div(&scale)?))?;
        let c = norm.coefficient("");
        let w = norm.add(&Terms::number(c.neg()))?;
        let r = strip_excluded(Algebraic::polynomial(w).combine("/", basis.base.clone())?);
        (c.exp()?, r)
    } else {
        let r = strip_excluded(u.clone().combine("/", basis.base.clone())?);
        (Exact::rational(Q::one()), r)
    };
    let k_val = alg_const(&ratio_alg)?.into_value();
    let k = small_int(&k_val).ok_or_else(unsupported)?;
    if k.unsigned_abs() > MAX_ATOM_DEG as u32 {
        return Err(unsupported());
    }
    if k >= 0 {
        AtomRat {
            num: AtomPoly::atom_power(k as usize, coeff)?,
            den: AtomPoly::one(),
        }
        .reduce()
    } else {
        AtomRat {
            num: AtomPoly::from_terms(Terms::number(coeff)),
            den: AtomPoly::atom_power(k.unsigned_abs() as usize, Exact::rational(Q::one()))?,
        }
        .reduce()
    }
}

fn positive_ratio(a: &Algebraic, b: &Algebraic) -> Result<Exact> {
    let ratio = strip_excluded(a.clone().combine("/", b.clone())?);
    let c = alg_const(&ratio)?;
    if !c.sign()?.is_gt() {
        return Err(unsupported());
    }
    Ok(c)
}

fn unify_ln_atoms(lns: &[Algebraic]) -> Result<Algebraic> {
    let u0 = lns.first().ok_or_else(unsupported)?;
    for ui in &lns[1..] {
        let c = positive_ratio(ui, u0)?;
        let _ = c.ln()?;
    }
    Ok(u0.clone())
}

fn unify_sqrt_atoms(sqrts: &[Algebraic]) -> Result<Algebraic> {
    let u0 = sqrts.first().ok_or_else(unsupported)?;
    for ui in &sqrts[1..] {
        let c = positive_ratio(ui, u0)?;
        let _ = c.root(2)?;
    }
    Ok(u0.clone())
}

fn build_exp_rat(v: &Value, var: char, basis: &ExpBasis, depth: usize) -> Result<AtomRat> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    if !has_var(v, var)? {
        return Ok(AtomRat::from_exact(eval_const(v)?));
    }
    match v {
        Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) => {
            Ok(AtomRat::from_algebraic(to_algebraic(v, var, depth + 1)?))
        }
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [a]) => build_exp_rat(a, var, basis, depth + 1),
            ("neg", [a]) => Ok(build_exp_rat(a, var, basis, depth + 1)?.neg()),
            ("+", [a, b]) => build_exp_rat(a, var, basis, depth + 1)?
                .add(build_exp_rat(b, var, basis, depth + 1)?),
            ("-", [a, b]) => build_exp_rat(a, var, basis, depth + 1)?
                .sub(build_exp_rat(b, var, basis, depth + 1)?),
            ("*", [a, b]) => build_exp_rat(a, var, basis, depth + 1)?
                .mul(build_exp_rat(b, var, basis, depth + 1)?),
            ("/", [a, b]) => build_exp_rat(a, var, basis, depth + 1)?
                .div(build_exp_rat(b, var, basis, depth + 1)?),
            ("^", [base, exp]) => {
                if let Some(k) = small_int(exp) {
                    return build_exp_rat(base, var, basis, depth + 1)?.pow(k);
                }
                if !has_var(base, var)? {
                    let b = eval_const(base)?;
                    if !b.sign()?.is_gt() {
                        return Err(unsupported());
                    }
                    let ln_b = b.ln()?;
                    let u = to_algebraic(exp, var, depth + 1)?;
                    if ln_b.is_zero() {
                        return Ok(AtomRat::from_exact(Exact::rational(Q::one())));
                    }
                    let scaled = strip_excluded(u.combine("*", alg_exact(ln_b))?);
                    return exp_to_atom_rat(&scaled, basis);
                }
                Err(unsupported())
            }
            ("exp", [a]) => {
                let u = to_algebraic(a, var, depth + 1)?;
                exp_to_atom_rat(&u, basis)
            }
            _ => Err(unsupported()),
        },
        _ => Err(unsupported()),
    }
}

fn build_ln_rat(v: &Value, var: char, base_u: &Algebraic, depth: usize) -> Result<AtomRat> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    if !has_var(v, var)? {
        return Ok(AtomRat::from_exact(eval_const(v)?));
    }
    match v {
        Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) => {
            Ok(AtomRat::from_algebraic(to_algebraic(v, var, depth + 1)?))
        }
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [a]) => build_ln_rat(a, var, base_u, depth + 1),
            ("neg", [a]) => Ok(build_ln_rat(a, var, base_u, depth + 1)?.neg()),
            ("+", [a, b]) => build_ln_rat(a, var, base_u, depth + 1)?
                .add(build_ln_rat(b, var, base_u, depth + 1)?),
            ("-", [a, b]) => build_ln_rat(a, var, base_u, depth + 1)?
                .sub(build_ln_rat(b, var, base_u, depth + 1)?),
            ("*", [a, b]) => build_ln_rat(a, var, base_u, depth + 1)?
                .mul(build_ln_rat(b, var, base_u, depth + 1)?),
            ("/", [a, b]) => build_ln_rat(a, var, base_u, depth + 1)?
                .div(build_ln_rat(b, var, base_u, depth + 1)?),
            ("^", [base, exp]) => {
                let k = small_int(exp).ok_or_else(unsupported)?;
                build_ln_rat(base, var, base_u, depth + 1)?.pow(k)
            }
            ("ln", [a]) => {
                let u = to_algebraic(a, var, depth + 1)?;
                if is_const_alg(&u) {
                    return Ok(AtomRat::from_exact(alg_const(&u)?.ln()?));
                }
                let c = positive_ratio(&u, base_u)?;
                let shift = c.ln()?;
                let atom = AtomRat {
                    num: AtomPoly::atom_power(1, Exact::rational(Q::one()))?,
                    den: AtomPoly::one(),
                };
                if shift.is_zero() {
                    Ok(atom)
                } else {
                    atom.add(AtomRat::from_exact(shift))
                }
            }
            ("log", [a, base]) => {
                if has_var(base, var)? {
                    return Err(unsupported());
                }
                let ln_b = eval_const(base)?.ln()?;
                if ln_b.is_zero() {
                    return Err(bad("A logarithm cannot have base one."));
                }
                let u = to_algebraic(a, var, depth + 1)?;
                let ln_u = if is_const_alg(&u) {
                    AtomRat::from_exact(alg_const(&u)?.ln()?)
                } else {
                    let c = positive_ratio(&u, base_u)?;
                    let shift = c.ln()?;
                    let atom = AtomRat {
                        num: AtomPoly::atom_power(1, Exact::rational(Q::one()))?,
                        den: AtomPoly::one(),
                    };
                    if shift.is_zero() {
                        atom
                    } else {
                        atom.add(AtomRat::from_exact(shift))?
                    }
                };
                ln_u.div(AtomRat::from_exact(ln_b))
            }
            _ => Err(unsupported()),
        },
        _ => Err(unsupported()),
    }
}

/// Solve `num(x, Z) = 0` where `Z = exp(base)` or `Z = ln(base)`.
/// Proves completeness by requiring `num(x, Z) = g(x) * P(Z)` with constant-coefficient `P`.
fn solve_atom_rat(
    rat: AtomRat,
    kind: AtomTag,
    base: &Algebraic,
    var: char,
    original: &Value,
) -> Result<SolveResult> {
    if rat.den.is_zero() {
        return Err(math_engine_core::MathError::DivisionByZero.into());
    }
    if rat.num.is_zero() {
        return Ok(SolveResult::Identity);
    }
    // For exp(V), Z > 0 everywhere on dom(V), so dividing out Z^m preserves the exact root set.
    let num = if kind == AtomTag::Exp {
        let shift = rat.num.min_degree();
        rat.num.shift_down(shift)
    } else {
        rat.num
    };

    let (&lead_deg, lead_poly) = num.terms.iter().next_back().ok_or_else(unsupported)?;
    let lead_coeff = lead_poly.leading();

    // Check whether every coefficient poly_k(x) is a constant multiple a_k * lead_poly(x).
    let mut z_coeffs: Vec<(usize, Exact)> = Vec::with_capacity(num.terms.len());
    for (&k, poly_k) in &num.terms {
        let a_k = poly_k.leading().div(&lead_coeff)?;
        let scaled = lead_poly.mul(&Terms::number(a_k.clone()))?;
        if poly_k.add(&scaled.neg())?.count() != 0 {
            return Err(unsupported());
        }
        z_coeffs.push((k, a_k));
    }

    let mut candidates: Vec<Value> = Vec::new();
    // Factor 1: lead_poly(x) = 0
    if lead_poly.degree() > 0 {
        match solve_terms_zero(lead_poly, var)? {
            SolveResult::Identity => return Ok(SolveResult::Identity),
            SolveResult::Roots(xs) => candidates.extend(xs),
        }
    }
    // Factor 2: P(Z) = 0
    if lead_deg > 0 {
        let mut p_z = Terms::default();
        let z_var = Terms::variable('z');
        for (deg, coeff) in z_coeffs {
            let term = z_var.pow(deg as u32)?.mul(&Terms::number(coeff))?;
            p_z = p_z.add(&term)?;
        }
        let z_roots = match solve_terms_zero(&p_z, 'z')? {
            SolveResult::Identity => return Ok(SolveResult::Identity),
            SolveResult::Roots(zs) => zs,
        };
        for z in z_roots {
            let target = match kind {
                AtomTag::Exp => {
                    if !approx::compare(&z, &number(0))?.is_gt() {
                        continue;
                    }
                    Exact::from_value(&z)?.ln()?
                }
                AtomTag::Ln => Exact::from_value(&z)?.exp()?,
            };
            // Solve base(x) = target  <=>  base.top(x) - target * base.bottom(x) = 0
            let eq_poly = base
                .top
                .add(&base.bottom.mul(&Terms::number(target))?.neg())?;
            match solve_terms_zero(&eq_poly, var)? {
                SolveResult::Identity => return Ok(SolveResult::Identity),
                SolveResult::Roots(xs) => candidates.extend(xs),
            }
        }
    }

    filter_candidates(original, var, candidates, false)
}

// ---------- Quadratic Extension K(x)[S] / Fraction Algebra for S = sqrt(U(x)) ----------

#[derive(Clone, PartialEq, Eq)]
struct QuadElem {
    a: Algebraic,
    b: Algebraic,
}

impl QuadElem {
    fn from_alg(a: Algebraic) -> Self {
        Self { a, b: alg_zero() }
    }

    fn one() -> Self {
        Self::from_alg(alg_one())
    }

    fn is_zero(&self) -> bool {
        alg_is_zero(&self.a) && alg_is_zero(&self.b)
    }

    fn neg(self) -> Self {
        Self {
            a: self.a.neg(),
            b: self.b.neg(),
        }
    }

    fn add(self, other: Self) -> Result<Self> {
        Ok(Self {
            a: strip_excluded(self.a.combine("+", other.a)?),
            b: strip_excluded(self.b.combine("+", other.b)?),
        })
    }

    fn mul(self, other: Self, u: &Algebraic) -> Result<Self> {
        let aa = strip_excluded(self.a.clone().combine("*", other.a.clone())?);
        let bb = strip_excluded(self.b.clone().combine("*", other.b.clone())?);
        let bbu = strip_excluded(bb.combine("*", u.clone())?);
        let ab = strip_excluded(self.a.combine("*", other.b)?);
        let ba = strip_excluded(self.b.combine("*", other.a)?);
        Ok(Self {
            a: strip_excluded(aa.combine("+", bbu)?),
            b: strip_excluded(ab.combine("+", ba)?),
        })
    }

    fn pow(self, mut n: u32, u: &Algebraic) -> Result<Self> {
        if n > MAX_ATOM_DEG as u32 {
            return Err(unsupported());
        }
        let mut acc = Self::one();
        let mut base = self;
        while n > 0 {
            if n & 1 == 1 {
                acc = acc.mul(base.clone(), u)?;
            }
            n >>= 1;
            if n > 0 {
                base = base.clone().mul(base, u)?;
            }
        }
        Ok(acc)
    }
}

#[derive(Clone)]
struct QuadRat {
    num: QuadElem,
    den: QuadElem,
}

impl QuadRat {
    fn from_alg(a: Algebraic) -> Self {
        Self {
            num: QuadElem::from_alg(a),
            den: QuadElem::one(),
        }
    }

    fn neg(self) -> Self {
        Self {
            num: self.num.neg(),
            den: self.den,
        }
    }

    fn add(self, other: Self, u: &Algebraic) -> Result<Self> {
        if self.den == other.den {
            return Ok(Self {
                num: self.num.add(other.num)?,
                den: self.den,
            });
        }
        let num = self
            .num
            .mul(other.den.clone(), u)?
            .add(other.num.mul(self.den.clone(), u)?)?;
        let den = self.den.mul(other.den, u)?;
        Ok(Self { num, den })
    }

    fn sub(self, other: Self, u: &Algebraic) -> Result<Self> {
        self.add(other.neg(), u)
    }

    fn mul(self, other: Self, u: &Algebraic) -> Result<Self> {
        Ok(Self {
            num: self.num.mul(other.num, u)?,
            den: self.den.mul(other.den, u)?,
        })
    }

    fn div(self, other: Self, u: &Algebraic) -> Result<Self> {
        if other.num.is_zero() {
            return Err(math_engine_core::MathError::DivisionByZero.into());
        }
        self.mul(
            Self {
                num: other.den,
                den: other.num,
            },
            u,
        )
    }

    fn pow(self, k: i32, u: &Algebraic) -> Result<Self> {
        if k == 0 {
            if self.num.is_zero() {
                return Err(bad("0 to the power 0 has no value."));
            }
            return Ok(Self::from_alg(alg_one()));
        }
        let (num, den) = if k < 0 {
            if self.num.is_zero() {
                return Err(math_engine_core::MathError::DivisionByZero.into());
            }
            (self.den, self.num)
        } else {
            (self.num, self.den)
        };
        let n = k.unsigned_abs();
        Ok(Self {
            num: num.pow(n, u)?,
            den: den.pow(n, u)?,
        })
    }
}

fn build_sqrt_rat(v: &Value, var: char, base_u: &Algebraic, depth: usize) -> Result<QuadRat> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    if !has_var(v, var)? {
        return Ok(QuadRat::from_alg(alg_exact(eval_const(v)?)));
    }
    match v {
        Value::Poly(_) | Value::Multi(_) | Value::Fraction(_) | Value::Algebraic(_) => {
            Ok(QuadRat::from_alg(to_algebraic(v, var, depth + 1)?))
        }
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [a]) => build_sqrt_rat(a, var, base_u, depth + 1),
            ("neg", [a]) => Ok(build_sqrt_rat(a, var, base_u, depth + 1)?.neg()),
            ("+", [a, b]) => build_sqrt_rat(a, var, base_u, depth + 1)?
                .add(build_sqrt_rat(b, var, base_u, depth + 1)?, base_u),
            ("-", [a, b]) => build_sqrt_rat(a, var, base_u, depth + 1)?
                .sub(build_sqrt_rat(b, var, base_u, depth + 1)?, base_u),
            ("*", [a, b]) => build_sqrt_rat(a, var, base_u, depth + 1)?
                .mul(build_sqrt_rat(b, var, base_u, depth + 1)?, base_u),
            ("/", [a, b]) => build_sqrt_rat(a, var, base_u, depth + 1)?
                .div(build_sqrt_rat(b, var, base_u, depth + 1)?, base_u),
            ("^", [base, exp]) => {
                if let Some(k) = small_int(exp) {
                    return build_sqrt_rat(base, var, base_u, depth + 1)?.pow(k, base_u);
                }
                if let Some(q) = exp.as_rational() {
                    if q.denom() == &BigInt::from(2) {
                        if let Some(n) = q.numer().to_i32().filter(|n| n.unsigned_abs() <= 15) {
                            let u = to_algebraic(base, var, depth + 1)?;
                            let sqrt_u = if is_const_alg(&u) {
                                QuadRat::from_alg(alg_exact(alg_const(&u)?.root(2)?))
                            } else {
                                let c = positive_ratio(&u, base_u)?;
                                QuadRat {
                                    num: QuadElem {
                                        a: alg_zero(),
                                        b: alg_exact(c.root(2)?),
                                    },
                                    den: QuadElem::one(),
                                }
                            };
                            let whole = n.div_euclid(2);
                            let whole_part = if whole == 0 {
                                QuadRat::from_alg(alg_one())
                            } else {
                                QuadRat::from_alg(strip_excluded(u.pow(whole)?))
                            };
                            return whole_part.mul(sqrt_u, base_u);
                        }
                    }
                }
                Err(unsupported())
            }
            ("sqrt", [a]) => {
                let u = to_algebraic(a, var, depth + 1)?;
                if is_const_alg(&u) {
                    return Ok(QuadRat::from_alg(alg_exact(alg_const(&u)?.root(2)?)));
                }
                let c = positive_ratio(&u, base_u)?;
                Ok(QuadRat {
                    num: QuadElem {
                        a: alg_zero(),
                        b: alg_exact(c.root(2)?),
                    },
                    den: QuadElem::one(),
                })
            }
            _ => Err(unsupported()),
        },
        _ => Err(unsupported()),
    }
}

fn solve_sqrt_rat(
    rat: QuadRat,
    base_u: &Algebraic,
    var: char,
    original: &Value,
) -> Result<SolveResult> {
    if rat.den.is_zero() {
        return Err(math_engine_core::MathError::DivisionByZero.into());
    }
    // Guard against piecewise-zero denominator C + D*sqrt(U) when U = (C/D)^2.
    if !alg_is_zero(&rat.den.a) && !alg_is_zero(&rat.den.b) {
        let norm = strip_excluded(
            strip_excluded(rat.den.a.clone().pow(2)?)
                .combine("-", strip_excluded(rat.den.b.clone().pow(2)?).combine("*", base_u.clone())?)?,
        );
        if alg_is_zero(&norm) {
            return Err(unsupported());
        }
    }
    if rat.num.is_zero() {
        return Ok(SolveResult::Identity);
    }

    let mut candidates = Vec::new();
    let squared_used;
    if alg_is_zero(&rat.num.b) {
        squared_used = false;
        match solve_terms_zero(&rat.num.a.top, var)? {
            SolveResult::Identity => return Ok(SolveResult::Identity),
            SolveResult::Roots(xs) => candidates.extend(xs),
        }
    } else if alg_is_zero(&rat.num.a) {
        squared_used = false;
        match solve_terms_zero(&rat.num.b.top, var)? {
            SolveResult::Identity => return Ok(SolveResult::Identity),
            SolveResult::Roots(xs) => candidates.extend(xs),
        }
        match solve_terms_zero(&base_u.top, var)? {
            SolveResult::Identity => return Ok(SolveResult::Identity),
            SolveResult::Roots(xs) => candidates.extend(xs),
        }
    } else {
        squared_used = true;
        // A + B*sqrt(U) = 0  ==>  A^2 - B^2 * U = 0.
        // If A^2 - B^2 * U vanishes identically, U = (A/B)^2 and the equation holds on an entire
        // sign region (piecewise identity), NOT a finite root set. Fail closed!
        let diff = strip_excluded(
            strip_excluded(rat.num.a.clone().pow(2)?)
                .combine("-", strip_excluded(rat.num.b.clone().pow(2)?).combine("*", base_u.clone())?)?,
        );
        if alg_is_zero(&diff) {
            return Err(unsupported());
        }
        match solve_terms_zero(&diff.top, var)? {
            SolveResult::Identity => return Err(unsupported()),
            SolveResult::Roots(xs) => candidates.extend(xs),
        }
    }

    filter_candidates(original, var, candidates, squared_used)
}

// ---------- Point Domain & Zero Verification on Original Tree ----------

fn eval_at_opt(expr: &Value, x0: &Value) -> Result<Option<Value>> {
    match at(expr, x0) {
        Ok(v) if v.is_real_number() => Ok(Some(v)),
        Ok(_) => Ok(None),
        Err(DslError::Math(
            math_engine_core::MathError::DivisionByZero | math_engine_core::MathError::DomainError(_),
        )) => Ok(None),
        Err(DslError::Runtime(_)) => Ok(None),
        Err(e) => Err(e),
    }
}

fn nonzero_at(expr: &Value, x0: &Value, depth: usize) -> Result<bool> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    if !in_domain_at(expr, x0, depth + 1)? {
        return Ok(false);
    }
    if let Value::Function(f) = expr {
        if f.op == "exp" {
            return Ok(true);
        }
        if f.op == "neg" && f.args.len() == 1 {
            return nonzero_at(&f.args[0], x0, depth + 1);
        }
        if matches!(f.op.as_str(), "*" | "/") && f.args.len() == 2 {
            return Ok(nonzero_at(&f.args[0], x0, depth + 1)?
                && nonzero_at(&f.args[1], x0, depth + 1)?);
        }
        if f.op == "^" && f.args.len() == 2 {
            if let Some(q) = f.args[1].as_rational() {
                if q.is_integer() {
                    return nonzero_at(&f.args[0], x0, depth + 1);
                }
            }
            if positive_at(&f.args[0], x0, depth + 1)? {
                return Ok(true);
            }
        }
    }
    let val = at(expr, x0)?;
    if !val.is_real_number() {
        return Err(unsupported());
    }
    Ok(!approx::compare(&val, &number(0))?.is_eq())
}

fn positive_at(expr: &Value, x0: &Value, depth: usize) -> Result<bool> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    if !in_domain_at(expr, x0, depth + 1)? {
        return Ok(false);
    }
    if let Value::Function(f) = expr {
        if f.op == "exp" {
            return Ok(true);
        }
    }
    let val = at(expr, x0)?;
    if !val.is_real_number() {
        return Err(unsupported());
    }
    Ok(approx::compare(&val, &number(0))?.is_gt())
}

/// Certify whether `x0` lies in the domain of every subexpression of `expr`.
/// Handles un-evaluable `exp(irrational)` nodes without falsely rejecting them.
fn in_domain_at(expr: &Value, x0: &Value, depth: usize) -> Result<bool> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    match expr {
        v if v.is_real_number() => Ok(true),
        Value::Poly(_) | Value::Multi(_) => Ok(true),
        Value::Fraction(_) | Value::Algebraic(_) => match at(expr, x0) {
            Ok(v) => Ok(v.is_real_number()),
            Err(DslError::Math(math_engine_core::MathError::DivisionByZero)) => Ok(false),
            Err(e) => Err(e),
        },
        Value::Function(f) => {
            for g in &f.positive {
                if !in_domain_at(g, x0, depth + 1)? || !positive_at(g, x0, depth + 1)? {
                    return Ok(false);
                }
            }
            if let Some(q) = f.quotient() {
                for p in q.excluded.iter().chain([&q.bottom]) {
                    let v = at(&Value::Poly(p.clone()), x0)?;
                    if approx::compare(&v, &number(0))?.is_eq() {
                        return Ok(false);
                    }
                }
                return Ok(true);
            }
            match (f.op.as_str(), f.args.as_slice()) {
                ("identity", [u]) => in_domain_at(u, x0, depth + 1),
                ("neg" | "exp" | "sin" | "cos" | "atan" | "abs", [u]) => {
                    in_domain_at(u, x0, depth + 1)
                }
                ("+" | "-" | "*", [u, v]) => {
                    Ok(in_domain_at(u, x0, depth + 1)? && in_domain_at(v, x0, depth + 1)?)
                }
                ("/", [u, v]) => Ok(in_domain_at(u, x0, depth + 1)?
                    && in_domain_at(v, x0, depth + 1)?
                    && nonzero_at(v, x0, depth + 1)?),
                ("ln", [u]) => {
                    if !in_domain_at(u, x0, depth + 1)? {
                        return Ok(false);
                    }
                    positive_at(u, x0, depth + 1)
                }
                ("log", [u, b]) => {
                    if !in_domain_at(u, x0, depth + 1)? || !in_domain_at(b, x0, depth + 1)? {
                        return Ok(false);
                    }
                    let bv = at(b, x0)?;
                    if !bv.is_real_number()
                        || !approx::compare(&bv, &number(0))?.is_gt()
                        || approx::compare(&bv, &number(1))?.is_eq()
                    {
                        return Ok(false);
                    }
                    positive_at(u, x0, depth + 1)
                }
                ("sqrt", [u]) => {
                    if !in_domain_at(u, x0, depth + 1)? {
                        return Ok(false);
                    }
                    let uv = at(u, x0)?;
                    if !uv.is_real_number() {
                        return Err(unsupported());
                    }
                    Ok(!approx::compare(&uv, &number(0))?.is_lt())
                }
                ("^", [u, v]) => {
                    if !in_domain_at(u, x0, depth + 1)? || !in_domain_at(v, x0, depth + 1)? {
                        return Ok(false);
                    }
                    if let Some(q) = v.as_rational() {
                        if q.is_zero() {
                            return nonzero_at(u, x0, depth + 1);
                        }
                        if q.is_integer() {
                            return if q.is_negative() {
                                nonzero_at(u, x0, depth + 1)
                            } else {
                                Ok(true)
                            };
                        }
                        let uv = at(u, x0)?;
                        if !uv.is_real_number() {
                            return Err(unsupported());
                        }
                        let ord = approx::compare(&uv, &number(0))?;
                        let even = q.denom().is_even();
                        return Ok(if q.is_negative() {
                            if even {
                                ord.is_gt()
                            } else {
                                !ord.is_eq()
                            }
                        } else if even {
                            !ord.is_lt()
                        } else {
                            true
                        });
                    }
                    positive_at(u, x0, depth + 1)
                }
                _ => Ok(eval_at_opt(expr, x0)?.is_some()),
            }
        }
        _ => Err(unsupported()),
    }
}

fn filter_candidates(
    original: &Value,
    _var: char,
    candidates: Vec<Value>,
    require_eval_zero: bool,
) -> Result<SolveResult> {
    let candidates = sort_dedup_real(candidates)?;
    let mut kept = Vec::new();
    for x0 in candidates {
        if !in_domain_at(original, &x0, 0)? {
            continue;
        }
        match at(original, &x0) {
            Ok(val) if val.is_real_number() => {
                if approx::compare(&val, &number(0))?.is_eq() {
                    kept.push(x0);
                }
            }
            Ok(_) => {
                if require_eval_zero {
                    return Err(unsupported());
                }
            }
            Err(DslError::Math(
                math_engine_core::MathError::DivisionByZero | math_engine_core::MathError::DomainError(_),
            ))
            | Err(DslError::Runtime(_)) => {
                // If squaring was used, we MUST verify the sign by exact evaluation.
                // Otherwise (exact algebraic factorization without squaring, e.g.
                // (x^2 - 2)*exp(x) at x = sqrt(2)), domain membership was already certified.
                if require_eval_zero {
                    return Err(unsupported());
                }
                kept.push(x0);
            }
            Err(e) => return Err(e),
        }
    }
    Ok(SolveResult::Roots(sort_dedup_real(kept)?))
}

// ---------- Top-Level Exact Solver Dispatch ----------

fn solve_outcome(expr: &Value, var: char) -> Result<SolveResult> {
    solve_outcome_depth(expr, var, 0)
}

fn solve_outcome_depth(expr: &Value, var: char, depth: usize) -> Result<SolveResult> {
    if depth > MAX_DEPTH {
        return Err(unsupported());
    }
    let vars = crate::formulas::variables(expr)?;
    if vars.iter().any(|&c| c != var) {
        return Err(bad("Use a function of one variable."));
    }
    if vars.is_empty() {
        let c = eval_const(expr)?;
        return Ok(if c.sign()?.is_eq() {
            SolveResult::Identity
        } else {
            SolveResult::Roots(Vec::new())
        });
    }

    let mut atoms = CollectedAtoms::new();
    if collect_atoms(expr, var, &mut atoms, 0).is_ok() {
        if atoms.kind_count() == 0 {
            let alg = to_algebraic(expr, var, 0)?;
            if alg.bottom.count() == 0 {
                return Err(math_engine_core::MathError::DivisionByZero.into());
            }
            return match solve_terms_zero(&alg.top, var)? {
                SolveResult::Identity => Ok(SolveResult::Identity),
                SolveResult::Roots(xs) => filter_candidates(expr, var, xs, true),
            };
        }
        if atoms.kind_count() == 1 {
            if !atoms.exps.is_empty() {
                let basis = unify_exp_atoms(&atoms.exps)?;
                let rat = build_exp_rat(expr, var, &basis, 0)?;
                return solve_atom_rat(rat, AtomTag::Exp, &basis.base, var, expr);
            }
            if !atoms.lns.is_empty() {
                let base_u = unify_ln_atoms(&atoms.lns)?;
                let rat = build_ln_rat(expr, var, &base_u, 0)?;
                return solve_atom_rat(rat, AtomTag::Ln, &base_u, var, expr);
            }
            if !atoms.sqrts.is_empty() {
                let base_u = unify_sqrt_atoms(&atoms.sqrts)?;
                let rat = build_sqrt_rat(expr, var, &base_u, 0)?;
                return solve_sqrt_rat(rat, &base_u, var, expr);
            }
        }
    }

    // Top-level structural factoring for mixed atom kinds (e.g. (ln(x)-1) / sqrt(4-x)).
    if let Value::Function(f) = expr {
        match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [a]) => {
                return match solve_outcome_depth(a, var, depth + 1)? {
                    SolveResult::Roots(xs) => filter_candidates(expr, var, xs, false),
                    SolveResult::Identity => Ok(SolveResult::Identity),
                };
            }
            ("neg", [a]) => return solve_outcome_depth(a, var, depth + 1),
            ("*", [a, b]) => {
                let ra = solve_outcome_depth(a, var, depth + 1)?;
                let rb = solve_outcome_depth(b, var, depth + 1)?;
                let (SolveResult::Roots(mut xs), SolveResult::Roots(ys)) = (ra, rb) else {
                    return Err(unsupported());
                };
                xs.extend(ys);
                return filter_candidates(expr, var, xs, false);
            }
            ("/", [a, b]) => {
                // Certify denominator is not identically zero before solving numerator = 0.
                let SolveResult::Roots(_) = solve_outcome_depth(b, var, depth + 1)? else {
                    return Err(math_engine_core::MathError::DivisionByZero.into());
                };
                let SolveResult::Roots(xs) = solve_outcome_depth(a, var, depth + 1)? else {
                    return Ok(SolveResult::Identity);
                };
                return filter_candidates(expr, var, xs, false);
            }
            _ => {}
        }
    }

    Err(unsupported())
}

/// Complete, domain-verified set of all real solutions of `expr(var) = 0`.
pub fn solve_exact(expr: &Value, var: char) -> Result<Vec<Value>> {
    match solve_outcome(expr, var)? {
        SolveResult::Roots(xs) => Ok(xs),
        SolveResult::Identity => Err(bad("This equation holds identically on its domain.")),
    }
}

/// Solve `left = right` for a single variable `var`, requiring a unique exact real solution.
pub fn solve_unique(left: &Value, right: &Value, var: char) -> Result<Value> {
    let mut vars = crate::formulas::variables(left)?;
    vars.extend(crate::formulas::variables(right)?);
    if vars.len() != 1 || !vars.contains(&var) {
        return Err(bad("Use an equation in one variable."));
    }
    let diff = if *right == number(0) {
        left.clone()
    } else if *left == number(0) {
        right.clone()
    } else {
        binary("-", left.clone(), right.clone())?
    };
    let roots = solve_exact(&diff, var)?;
    match roots.as_slice() {
        [only] => Ok(only.clone()),
        [] => Err(bad("No real solution exists in the domain.")),
        _ => Err(bad(
            "This equation has more than one solution; use roots() or solve().",
        )),
    }
}

/// Exact sorted real zeros of `f` in the closed rational interval `[lo, hi]`.
pub fn interval_zeros(args: &[Value]) -> Result<Vec<Value>> {
    let [f, lo @ Value::Rational(a), hi @ Value::Rational(b)] = args else {
        return Err(bad("Give a function and two rational endpoints."));
    };
    if a > b || a.bits().max(b.bits()) > 512 {
        return Err(bad("Use valid increasing rational endpoints."));
    }
    let Some(var) = variable(f)? else {
        let c = eval_const(f)?;
        if c.sign()?.is_eq() {
            return Err(bad("The zero function has infinitely many zeros."));
        }
        return Ok(Vec::new());
    };
    let roots = solve_exact(f, var)?;
    let mut inside = Vec::new();
    for r in roots {
        if !approx::compare(&r, lo)?.is_lt() && !approx::compare(&r, hi)?.is_gt() {
            inside.push(r);
        }
    }
    Ok(inside)
}

// ---------- Interval Continuity Proof & Global Extrema ----------

fn terms_signs_on(p: &Terms, var: char, a: &Q, b: &Q) -> Result<Vec<Ordering>> {
    if p.variables().iter().any(|&c| c != var) {
        return Err(unsupported());
    }
    if p.count() == 0 {
        return Ok(vec![Ordering::Equal]);
    }
    if p.degree() == 0 {
        return Ok(vec![p.leading().sign()?]);
    }
    if let Some((sparse, scale)) = p.proportional()? {
        let poly = sparse.univariate(var)?;
        let mut s = signs(&poly, Some(a), true, Some(b), true)?;
        if scale.sign()?.is_lt() {
            s = s.into_iter().map(Ordering::reverse).collect();
        }
        return Ok(s);
    }
    if p.degree() <= 2 {
        let (roots, _) = p.zeros(var, false)?;
        let lo = Value::Rational(a.clone());
        let hi = Value::Rational(b.clone());
        let mut pts = vec![lo.clone()];
        let mut has_root = false;
        for r in sort_dedup_real(roots)? {
            let ca = approx::compare(&r, &lo)?;
            let cb = approx::compare(&r, &hi)?;
            if !ca.is_lt() && !cb.is_gt() {
                has_root = true;
                if ca.is_gt() && cb.is_lt() {
                    pts.push(r);
                }
            }
        }
        pts.push(hi);
        let alg = Algebraic::polynomial(p.clone());
        let key = symbols::show(var, false);
        let eval_sign = |x: &Value| -> Result<Ordering> {
            let env = BTreeMap::from([(key.clone(), x.clone())]);
            Ok(alg.at(&env)?.top.leading().sign()?)
        };
        let mut out = Vec::new();
        if has_root {
            out.push(Ordering::Equal);
        }
        out.push(eval_sign(&pts[0])?);
        if let Some(last) = pts.last() {
            out.push(eval_sign(last)?);
        }
        let half = Exact::rational(Q::from_ratio(1, 2)?);
        for pair in pts.windows(2) {
            let mid = Exact::from_value(&pair[0])?
                .add(&Exact::from_value(&pair[1])?)?
                .mul(&half)?
                .into_value();
            out.push(eval_sign(&mid)?);
        }
        return Ok(out);
    }
    Err(unsupported())
}

fn alg_signs_on(u: &Value, var: char, a: &Q, b: &Q) -> Result<Option<Vec<Ordering>>> {
    if u.is_real_number() {
        return Ok(Some(vec![approx::compare(u, &number(0))?]));
    }
    if let Value::Poly(p) = u {
        return Ok(Some(signs(p, Some(a), true, Some(b), true)?));
    }
    if let Ok(q) = Quotient::from_value(u, var) {
        for d in q.excluded.iter().chain([&q.bottom]) {
            if signs(d, Some(a), true, Some(b), true)?.contains(&Ordering::Equal) {
                return Ok(None);
            }
        }
        let mut s = signs(&q.top, Some(a), true, Some(b), true)?;
        if q.bottom.eval(a).is_negative() {
            s = s.into_iter().map(Ordering::reverse).collect();
        }
        return Ok(Some(s));
    }
    if let Ok(alg) = Algebraic::from_value(u) {
        for d in alg.excluded.iter().chain([&alg.bottom]) {
            if terms_signs_on(d, var, a, b)?.contains(&Ordering::Equal) {
                return Ok(None);
            }
        }
        let mut s = terms_signs_on(&alg.top, var, a, b)?;
        let bot_s = terms_signs_on(&alg.bottom, var, a, b)?;
        if bot_s.contains(&Ordering::Less) {
            s = s.into_iter().map(Ordering::reverse).collect();
        }
        return Ok(Some(s));
    }
    Ok(None)
}

pub(crate) fn positive_guard_on(g: &Value, var: char, a: &Q, b: &Q) -> Result<Option<bool>> {
    if let Some(s) = alg_signs_on(g, var, a, b)? {
        return Ok(Some(!s.is_empty() && s.iter().all(|o| o.is_gt())));
    }
    if positive_on(g, var, a, b, 0)? {
        return Ok(Some(true));
    }
    Ok(None)
}

fn positive_on(u: &Value, var: char, a: &Q, b: &Q, depth: usize) -> Result<bool> {
    if depth > MAX_DEPTH {
        return Ok(false);
    }
    if let Some(s) = alg_signs_on(u, var, a, b)? {
        return Ok(!s.is_empty() && s.iter().all(|o| o.is_gt()));
    }
    let Value::Function(f) = u else {
        return Ok(false);
    };
    let mut tmp = Vec::new();
    match (f.op.as_str(), f.args.as_slice()) {
        ("identity", [arg]) => positive_on(arg, var, a, b, depth + 1),
        ("exp", [arg]) => Ok(domain_continuous_on(arg, var, a, b, &mut tmp, depth + 1).is_ok()),
        ("sqrt", [arg]) => positive_on(arg, var, a, b, depth + 1),
        ("ln", [arg]) => {
            let shifted = binary("-", arg.clone(), number(1))?;
            positive_on(&shifted, var, a, b, depth + 1)
        }
        ("+", [x, y]) => Ok(
            (positive_on(x, var, a, b, depth + 1)? && nonnegative_on(y, var, a, b, depth + 1)?)
                || (nonnegative_on(x, var, a, b, depth + 1)?
                    && positive_on(y, var, a, b, depth + 1)?),
        ),
        ("*" | "/", [x, y]) => Ok(positive_on(x, var, a, b, depth + 1)?
            && positive_on(y, var, a, b, depth + 1)?),
        ("^", [base, exp]) => {
            if let Some(q) = exp.as_rational() {
                if q.is_integer() && q.numer().is_even() && !q.is_zero() {
                    return nonzero_on(base, var, a, b, depth + 1);
                }
            }
            Ok(positive_on(base, var, a, b, depth + 1)?
                && domain_continuous_on(exp, var, a, b, &mut tmp, depth + 1).is_ok())
        }
        _ => Ok(false),
    }
}

fn nonnegative_on(u: &Value, var: char, a: &Q, b: &Q, depth: usize) -> Result<bool> {
    if depth > MAX_DEPTH {
        return Ok(false);
    }
    if let Some(s) = alg_signs_on(u, var, a, b)? {
        return Ok(!s.is_empty() && !s.contains(&Ordering::Less));
    }
    let Value::Function(f) = u else {
        return Ok(false);
    };
    let mut tmp = Vec::new();
    match (f.op.as_str(), f.args.as_slice()) {
        ("identity", [arg]) => nonnegative_on(arg, var, a, b, depth + 1),
        ("exp", [arg]) => Ok(domain_continuous_on(arg, var, a, b, &mut tmp, depth + 1).is_ok()),
        ("sqrt", [arg]) => nonnegative_on(arg, var, a, b, depth + 1),
        ("abs", [arg]) => Ok(domain_continuous_on(arg, var, a, b, &mut tmp, depth + 1).is_ok()),
        ("ln", [arg]) => {
            let shifted = binary("-", arg.clone(), number(1))?;
            nonnegative_on(&shifted, var, a, b, depth + 1)
        }
        ("+" | "*", [x, y]) => Ok(nonnegative_on(x, var, a, b, depth + 1)?
            && nonnegative_on(y, var, a, b, depth + 1)?),
        ("^", [base, exp]) => {
            if let Some(q) = exp.as_rational() {
                if q.is_integer() && q.numer().is_even() && !q.is_negative() && !q.is_zero() {
                    return Ok(domain_continuous_on(base, var, a, b, &mut tmp, depth + 1).is_ok());
                }
            }
            positive_on(u, var, a, b, depth + 1)
        }
        _ => positive_on(u, var, a, b, depth + 1),
    }
}

fn nonzero_on(u: &Value, var: char, a: &Q, b: &Q, depth: usize) -> Result<bool> {
    if depth > MAX_DEPTH {
        return Ok(false);
    }
    if let Some(s) = alg_signs_on(u, var, a, b)? {
        return Ok(!s.is_empty() && !s.contains(&Ordering::Equal));
    }
    let Value::Function(f) = u else {
        return Ok(false);
    };
    let mut tmp = Vec::new();
    match (f.op.as_str(), f.args.as_slice()) {
        ("identity", [x]) => nonzero_on(x, var, a, b, depth + 1),
        ("neg", [x]) => nonzero_on(x, var, a, b, depth + 1),
        ("exp", [arg]) => Ok(domain_continuous_on(arg, var, a, b, &mut tmp, depth + 1).is_ok()),
        ("sqrt", [arg]) => positive_on(arg, var, a, b, depth + 1),
        ("*" | "/", [x, y]) => Ok(nonzero_on(x, var, a, b, depth + 1)?
            && nonzero_on(y, var, a, b, depth + 1)?),
        ("^", [base, exp]) => {
            if let Some(q) = exp.as_rational() {
                if q.is_integer() {
                    return nonzero_on(base, var, a, b, depth + 1);
                }
            }
            positive_on(base, var, a, b, depth + 1)
        }
        _ => positive_on(u, var, a, b, depth + 1),
    }
}

fn collect_interior_zeros(
    u: &Value,
    var: char,
    a: &Q,
    b: &Q,
    nondiff: &mut Vec<Value>,
) -> Result<()> {
    let lo = Value::Rational(a.clone());
    let hi = Value::Rational(b.clone());
    let roots = solve_exact(u, var)?;
    for r in roots {
        if approx::compare(&r, &lo)?.is_gt() && approx::compare(&r, &hi)?.is_lt() {
            nondiff.push(r);
        }
    }
    Ok(())
}

/// Certify that `f` is defined and continuous on the entire closed interval `[a, b]`,
/// and collect any interior points in `(a, b)` where `f` may fail to be differentiable.
fn domain_continuous_on(
    f: &Value,
    var: char,
    a: &Q,
    b: &Q,
    nondiff: &mut Vec<Value>,
    depth: usize,
) -> Result<()> {
    if depth > MAX_DEPTH {
        return Err(bad("Expression too deeply nested."));
    }
    if f.is_real_number() || matches!(f, Value::Poly(_)) {
        return Ok(());
    }
    if let Value::Multi(s) = f {
        s.univariate(var)?;
        return Ok(());
    }
    if let Value::Fraction(_) = f {
        let q = Quotient::from_value(f, var)?;
        for d in q.excluded.iter().chain([&q.bottom]) {
            if signs(d, Some(a), true, Some(b), true)?.contains(&Ordering::Equal) {
                return Err(bad("The interval contains an excluded input."));
            }
        }
        return Ok(());
    }
    if let Value::Algebraic(alg) = f {
        for d in alg.excluded.iter().chain([&alg.bottom]) {
            if terms_signs_on(d, var, a, b)?.contains(&Ordering::Equal) {
                return Err(bad("The interval contains an excluded input."));
            }
        }
        return Ok(());
    }
    let Value::Function(t) = f else {
        return Err(bad("Expected a real function of one variable."));
    };
    for g in &t.positive {
        domain_continuous_on(g, var, a, b, nondiff, depth + 1)?;
        if !positive_on(g, var, a, b, depth + 1)? {
            return Err(bad("Logarithm argument is not strictly positive on the interval."));
        }
    }
    if let Some(q) = t.quotient() {
        for d in q.excluded.iter().chain([&q.bottom]) {
            if signs(d, Some(a), true, Some(b), true)?.contains(&Ordering::Equal) {
                return Err(bad("The interval contains an excluded input."));
            }
        }
        return Ok(());
    }
    match (t.op.as_str(), t.args.as_slice()) {
        ("identity", [u]) => domain_continuous_on(u, var, a, b, nondiff, depth + 1),
        ("neg" | "exp" | "sin" | "cos" | "atan", [u]) => {
            domain_continuous_on(u, var, a, b, nondiff, depth + 1)
        }
        ("+" | "-" | "*", [u, v]) => {
            domain_continuous_on(u, var, a, b, nondiff, depth + 1)?;
            domain_continuous_on(v, var, a, b, nondiff, depth + 1)
        }
        ("/", [u, v]) => {
            domain_continuous_on(u, var, a, b, nondiff, depth + 1)?;
            domain_continuous_on(v, var, a, b, nondiff, depth + 1)?;
            if !nonzero_on(v, var, a, b, depth + 1)? {
                return Err(bad("The interval contains an excluded denominator input."));
            }
            Ok(())
        }
        ("ln", [u]) => {
            domain_continuous_on(u, var, a, b, nondiff, depth + 1)?;
            if !positive_on(u, var, a, b, depth + 1)? {
                return Err(bad("Logarithm argument is not strictly positive on the interval."));
            }
            Ok(())
        }
        ("log", [u, base]) => {
            if has_var(base, var)? {
                return Err(bad("Logarithm base must be constant."));
            }
            let b_ex = eval_const(base)?;
            if !b_ex.sign()?.is_gt() || b_ex.ln()?.is_zero() {
                return Err(bad("Logarithm base must be positive and not one."));
            }
            domain_continuous_on(u, var, a, b, nondiff, depth + 1)?;
            if !positive_on(u, var, a, b, depth + 1)? {
                return Err(bad("Logarithm argument is not strictly positive on the interval."));
            }
            Ok(())
        }
        ("sqrt", [u]) => {
            domain_continuous_on(u, var, a, b, nondiff, depth + 1)?;
            if !nonnegative_on(u, var, a, b, depth + 1)? {
                return Err(bad("Square root argument is negative on the interval."));
            }
            if !positive_on(u, var, a, b, depth + 1)? {
                collect_interior_zeros(u, var, a, b, nondiff)?;
            }
            Ok(())
        }
        ("abs", [u]) => {
            domain_continuous_on(u, var, a, b, nondiff, depth + 1)?;
            if !nonzero_on(u, var, a, b, depth + 1)? {
                collect_interior_zeros(u, var, a, b, nondiff)?;
            }
            Ok(())
        }
        ("^", [u, v]) => {
            domain_continuous_on(u, var, a, b, nondiff, depth + 1)?;
            if let Some(q) = v.as_rational() {
                if q.is_zero() {
                    if !nonzero_on(u, var, a, b, depth + 1)? {
                        return Err(bad("0 to the power 0 occurs on the interval."));
                    }
                    return Ok(());
                }
                if q.is_integer() {
                    if q.is_negative() && !nonzero_on(u, var, a, b, depth + 1)? {
                        return Err(bad("Negative power has a zero base on the interval."));
                    }
                    return Ok(());
                }
                let even = q.denom().is_even();
                if q.is_negative() {
                    let ok = if even {
                        positive_on(u, var, a, b, depth + 1)?
                    } else {
                        nonzero_on(u, var, a, b, depth + 1)?
                    };
                    if !ok {
                        return Err(bad("Fractional power is undefined on the interval."));
                    }
                    return Ok(());
                }
                if even && !nonnegative_on(u, var, a, b, depth + 1)? {
                    return Err(bad("Even fractional power is negative on the interval."));
                }
                if *q < Q::one() && !nonzero_on(u, var, a, b, depth + 1)? {
                    collect_interior_zeros(u, var, a, b, nondiff)?;
                }
                return Ok(());
            }
            domain_continuous_on(v, var, a, b, nondiff, depth + 1)?;
            if !positive_on(u, var, a, b, depth + 1)? {
                return Err(bad("Variable exponent requires a strictly positive base on the interval."));
            }
            Ok(())
        }
        _ => Err(bad("Cannot certify continuity of this function on the interval.")),
    }
}

/// Extract an exact affine expression `a * var + b` where `a` and `b` are exact constants.
fn extract_affine_exact(expr: &Value, var: char, depth: usize) -> Option<(Exact, Exact)> {
    if depth > 24 {
        return None;
    }
    if !has_var(expr, var).ok()? {
        return Some((Exact::rational(Q::zero()), eval_const(expr).ok()?));
    }
    match expr {
        Value::Poly(p) if p.var == var && p.degree().unwrap_or(0) <= 1 => {
            let b = p.coeffs.first().cloned().unwrap_or_else(Q::zero);
            let a = p.coeffs.get(1).cloned().unwrap_or_else(Q::zero);
            Some((Exact::rational(a), Exact::rational(b)))
        }
        Value::Multi(s) => {
            let p = s.univariate(var).ok()?;
            extract_affine_exact(&Value::Poly(p), var, depth + 1)
        }
        Value::Algebraic(alg) if alg.bottom.count() == 1 && alg.bottom.variables().is_empty() => {
            let d = alg.bottom.leading();
            if d.is_zero() || alg.top.degree_in(var) > 1 || alg.top.variables().iter().any(|&v| v != var) {
                return None;
            }
            let a_t = alg.top.coefficient_in(var, 1);
            let b_t = alg.top.coefficient_in(var, 0);
            let a = if a_t.count() == 0 { Exact::rational(Q::zero()) } else { a_t.leading() };
            let b = if b_t.count() == 0 { Exact::rational(Q::zero()) } else { b_t.leading() };
            Some((a.div(&d).ok()?, b.div(&d).ok()?))
        }
        Value::Function(f) => match (f.op.as_str(), f.args.as_slice()) {
            ("identity", [u]) => extract_affine_exact(u, var, depth + 1),
            ("neg", [u]) => {
                let (a, b) = extract_affine_exact(u, var, depth + 1)?;
                Some((a.neg(), b.neg()))
            }
            ("+" | "-", [u, v]) => {
                let (a1, b1) = extract_affine_exact(u, var, depth + 1)?;
                let (a2, b2) = extract_affine_exact(v, var, depth + 1)?;
                if f.op == "+" {
                    Some((a1.add(&a2).ok()?, b1.add(&b2).ok()?))
                } else {
                    Some((a1.add(&a2.neg()).ok()?, b1.add(&b2.neg()).ok()?))
                }
            }
            ("*", [u, v]) => {
                let (a1, b1) = extract_affine_exact(u, var, depth + 1)?;
                let (a2, b2) = extract_affine_exact(v, var, depth + 1)?;
                if a1.is_zero() {
                    Some((b1.mul(&a2).ok()?, b1.mul(&b2).ok()?))
                } else if a2.is_zero() {
                    Some((a1.mul(&b2).ok()?, b1.mul(&b2).ok()?))
                } else {
                    None
                }
            }
            ("/", [u, v]) => {
                let (a1, b1) = extract_affine_exact(u, var, depth + 1)?;
                let (a2, b2) = extract_affine_exact(v, var, depth + 1)?;
                if !a2.is_zero() || b2.is_zero() {
                    return None;
                }
                Some((a1.div(&b2).ok()?, b1.div(&b2).ok()?))
            }
            _ => None,
        },
        _ => None,
    }
}

/// Extract `c * trig(a*var + b) + d` (`trig` in `"sin" | "cos"`) for bounded critical-point solving.
fn extract_single_trig(expr: &Value, var: char, depth: usize) -> Option<(String, Exact, Exact, Exact, Exact)> {
    if depth > 24 {
        return None;
    }
    let Value::Function(f) = expr else {
        return None;
    };
    match (f.op.as_str(), f.args.as_slice()) {
        ("identity", [u]) => extract_single_trig(u, var, depth + 1),
        ("sin" | "cos", [arg]) => {
            let (a, b) = extract_affine_exact(arg, var, depth + 1)?;
            if a.is_zero() {
                return None;
            }
            Some((f.op.clone(), a, b, Exact::rational(Q::one()), Exact::rational(Q::zero())))
        }
        ("neg", [u]) => {
            let (kind, a, b, c, d) = extract_single_trig(u, var, depth + 1)?;
            Some((kind, a, b, c.neg(), d.neg()))
        }
        ("+" | "-", [u, v]) => {
            let u_has = has_var(u, var).ok()?;
            let v_has = has_var(v, var).ok()?;
            if u_has && !v_has {
                let (kind, a, b, c, d) = extract_single_trig(u, var, depth + 1)?;
                let k = eval_const(v).ok()?;
                let nd = if f.op == "+" { d.add(&k).ok()? } else { d.add(&k.neg()).ok()? };
                Some((kind, a, b, c, nd))
            } else if !u_has && v_has {
                let k = eval_const(u).ok()?;
                let (kind, a, b, c, d) = extract_single_trig(v, var, depth + 1)?;
                if f.op == "+" {
                    Some((kind, a, b, c, d.add(&k).ok()?))
                } else {
                    Some((kind, a, b, c.neg(), k.add(&d.neg()).ok()?))
                }
            } else {
                None
            }
        }
        ("*", [u, v]) => {
            let u_has = has_var(u, var).ok()?;
            let v_has = has_var(v, var).ok()?;
            if u_has && !v_has {
                let (kind, a, b, c, d) = extract_single_trig(u, var, depth + 1)?;
                let k = eval_const(v).ok()?;
                if k.is_zero() { return None; }
                Some((kind, a, b, c.mul(&k).ok()?, d.mul(&k).ok()?))
            } else if !u_has && v_has {
                let k = eval_const(u).ok()?;
                if k.is_zero() { return None; }
                let (kind, a, b, c, d) = extract_single_trig(v, var, depth + 1)?;
                Some((kind, a, b, c.mul(&k).ok()?, d.mul(&k).ok()?))
            } else {
                None
            }
        }
        ("/", [u, v]) => {
            if has_var(v, var).ok()? {
                return None;
            }
            let k = eval_const(v).ok()?;
            if k.is_zero() {
                return None;
            }
            let (kind, a, b, c, d) = extract_single_trig(u, var, depth + 1)?;
            Some((kind, a, b, c.div(&k).ok()?, d.div(&k).ok()?))
        }
        _ => None,
    }
}

fn bounded_trig_roots(df: &Value, var: char, lo: &Value, hi: &Value) -> Result<Vec<Value>> {
    let Some((kind, a, b, c, d)) = extract_single_trig(df, var, 0) else {
        return Err(unsupported());
    };
    if c.is_zero() {
        return Err(unsupported());
    }
    let rhs = d.neg().div(&c)?.into_value();
    let inv_name = if kind == "sin" { "asin" } else { "acos" };
    let mut series = math_engine_core::Periodic::inverse(inv_name, &rhs)?;
    if !b.is_zero() {
        series = series.transform("sub", &[b.into_value()])?;
    }
    series = series.transform("div", &[a.into_value()])?;
    let Value::Set(candidates) = series.within(&[lo.clone(), hi.clone(), Value::Text("()".into())])? else {
        return Err(unsupported());
    };
    let zero = Value::Rational(Q::zero());
    let mut verified = Vec::new();
    for r in candidates {
        if approx::compare(&at(df, &r)?, &zero)?.is_eq() {
            verified.push(r);
        }
    }
    Ok(verified)
}

/// Exact global maximum or minimum of a continuous elementary function on `[lo, hi]`.
/// Checks endpoints, intermediate holes/poles/domain boundaries, interior critical points,
/// and uniqueness of the extremal location.
pub fn extremum(name: &str, f: &Value, lo: &Value, hi: &Value) -> Result<Value> {
    if !lo.is_real_number() || !hi.is_real_number() || !approx::compare(lo, hi)?.is_lt() {
        return Err(bad("Use an increasing real interval."));
    }
    let a = match lo {
        Value::Rational(q) => {
            if q.bits() > 512 {
                return Err(bad("Use an increasing rational interval."));
            }
            q.clone()
        }
        _ => approx::bounds(lo, 32).ok_or_else(|| bad("Could not bound interval endpoint."))?.0,
    };
    let b = match hi {
        Value::Rational(q) => {
            if q.bits() > 512 {
                return Err(bad("Use an increasing rational interval."));
            }
            q.clone()
        }
        _ => approx::bounds(hi, 32).ok_or_else(|| bad("Could not bound interval endpoint."))?.1,
    };
    let vars: BTreeSet<char> = crate::formulas::variables(f)?;
    if vars.len() > 1 {
        return Err(bad("Use a function of one variable."));
    }
    let Some(&var) = vars.first() else {
        let value = eval_const(f)?.into_value();
        return Ok(Value::Record(BTreeMap::from([("value".into(), value)])));
    };

    let mut nondiff = Vec::new();
    domain_continuous_on(f, var, &a, &b, &mut nondiff, 0)?;

    let df = slope(f, var)?;
    let interior = match solve_outcome(&df, var) {
        Ok(SolveResult::Identity) => {
            if !nondiff.is_empty() {
                return Err(bad("Cannot certify constant behavior across a corner."));
            }
            let value = at(f, lo)?;
            if !value.is_real_number() {
                return Err(bad("Could not evaluate extremal value."));
            }
            return Ok(Value::Record(BTreeMap::from([("value".into(), value)])));
        }
        Ok(SolveResult::Roots(mut crit)) => {
            crit.extend(nondiff);
            let mut inside = Vec::new();
            for c in crit {
                if approx::compare(&c, lo)?.is_gt() && approx::compare(&c, hi)?.is_lt() {
                    inside.push(c);
                }
            }
            sort_dedup_real(inside)?
        }
        Err(err) => {
            if let Ok(mut crit) = bounded_trig_roots(&df, var, lo, hi) {
                crit.extend(nondiff);
                let mut inside = Vec::new();
                for c in crit {
                    if approx::compare(&c, lo)?.is_gt() && approx::compare(&c, hi)?.is_lt() {
                        inside.push(c);
                    }
                }
                sort_dedup_real(inside)?
            } else {
                return Err(err);
            }
        }
    };

    let mut best_x = lo.clone();
    let mut best_y = at(f, &best_x)?;
    if !best_y.is_real_number() {
        return Err(bad("Could not evaluate function at left endpoint."));
    }
    let mut unique = true;

    for other in interior.into_iter().chain(std::iter::once(hi.clone())) {
        let y = at(f, &other)?;
        if !y.is_real_number() {
            return Err(bad("Could not evaluate function at critical point or endpoint."));
        }
        let order = approx::compare(&y, &best_y)?;
        if order.is_eq() {
            unique = false;
        } else if order.is_gt() == (name == "maximum") {
            best_x = other;
            best_y = y;
            unique = true;
        }
    }

    let mut fields = BTreeMap::from([("value".into(), best_y)]);
    if unique {
        fields.insert("at".into(), best_x);
    }
    Ok(Value::Record(fields))
}
