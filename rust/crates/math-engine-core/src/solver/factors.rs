//! Bounded fallbacks for a small polynomial left after rational roots and
//! powers of x. A search limit is never evidence that a root does not exist.
use super::*;

fn small(p: &Poly) -> bool {
    matches!(p.degree(), Some(4..=16)) && p.coeffs.iter().all(|c| c.bits() <= 64)
}

/// Sturm's theorem counts distinct real zeros from the changes of sign at
/// the two infinities. Only use a completed count of zero to omit a factor.
pub(super) fn no_real_roots(p: &Poly) -> Result<bool, MathError> {
    if !small(p) || !p.degree().unwrap().is_multiple_of(2) {
        return Ok(false);
    }
    let (mut a, mut b) = (p.clone(), p.derivative());
    let mut count = 0;
    while !b.is_zero() {
        // A pair with equal parity changes sign equally often at either end.
        if a.degree().unwrap() % 2 != b.degree().unwrap() % 2 {
            let same = a.leading().unwrap().is_negative() == b.leading().unwrap().is_negative();
            count += if same { 1 } else { -1 };
        }
        let (_, r) = a.div_rem(&b)?;
        a = b;
        b = r.neg();
        if let Some(lead) = b.leading() {
            b = b.scale(&Rational::one().checked_div(&lead.abs())?);
            if b.coeffs.iter().any(|q| q.bits() > 2048) {
                return Ok(false);
            }
        }
    }
    Ok(count == 0)
}

fn at(p: &[i64], x: i64) -> i64 {
    p.iter().rev().fold(0, |y, c| y * x + c)
}

struct Sample {
    x: i64,
    values: Vec<i64>,
    basis: Vec<i64>,
}

/// Kronecker's method. An integer factor evaluated at x must divide p(x).
/// Interpolate it one point at a time, discarding noninteger coefficients.
/// The small evaluations are only filters. Exact division proves the split.
fn search(
    p: &Poly,
    scaled: &[i64],
    samples: &[Sample],
    q: &[i64],
    remaining: &mut usize,
) -> Option<(Poly, Poly)> {
    let Some((s, tail)) = samples.split_first() else {
        let lead = *q.last()?;
        if lead == 0 || scaled.last()? % lead != 0 {
            return None;
        }
        for x in [-4, 4] {
            let d = at(q, x);
            if d == 0 || at(scaled, x) % d != 0 {
                return None;
            }
        }
        let factor = Poly::new(p.var, q.iter().copied().map(Rational::from_i64).collect());
        let (other, rest) = p.div_rem(&factor).ok()?;
        return rest.is_zero().then_some((factor, other));
    };
    let y = at(q, s.x);
    let step = at(&s.basis, s.x);
    for &value in &s.values {
        *remaining = remaining.checked_sub(1)?;
        if (value - y) % step != 0 {
            continue;
        }
        let k = (value - y) / step;
        let next: Vec<_> = s.basis.iter().enumerate().map(|(j, b)| k * b + q.get(j).unwrap_or(&0)).collect();
        if let Some(pair) = search(p, scaled, tail, &next, remaining) {
            return Some(pair);
        }
    }
    None
}

pub(super) fn split(p: &Poly) -> Option<(Poly, Poly)> {
    let pair = try_split(p, &mut false)?;
    crate::certified!(
        certify_product(p, &[pair.0.clone(), pair.1.clone()]),
        "polynomial split failed proved product check"
    );
    Some(pair)
}

/// The product of `factors` equals `p`, checked coefficient-by-coefficient with the proved
/// polynomial-equality checker. This holds for polynomials over a field when the coefficient
/// vectors agree.
fn certify_product(p: &Poly, factors: &[Poly]) -> bool {
    let mut product = Poly::constant(p.var, Rational::one());
    for f in factors {
        match product.mul(f) {
            Ok(next) => product = next,
            Err(_) => return false,
        }
    }
    let Some(pl) = p.leading() else { return false };
    let Some(ql) = product.leading() else { return false };
    let Ok(scale) = pl.checked_div(ql) else { return false };
    let scaled = product.scale(&scale);
    let coeff_p: Vec<_> = p.coeffs.iter().map(Rational::to_ratio).collect();
    let coeff_q: Vec<_> = scaled.coeffs.iter().map(Rational::to_ratio).collect();
    crate::school::poly::check_poly_eq(&coeff_p, &coeff_q)
}

// Deflating a verified factor is safe on a partial search. Declaring a
// remainder irreducible requires all possible factor degrees to be exhausted.
fn try_split(p: &Poly, complete: &mut bool) -> Option<(Poly, Poly)> {
    if !small(p) {
        return None;
    }
    let monic = p.monic().ok()?;
    let lcm = monic.coeffs.iter().fold(BigInt::from(1), |d, c| d.lcm(c.denom()));
    // At degree <= 16 and |x| <= 4 these scaled evaluations fit i64.
    // Interpolants use at most seven consecutive points with |y| <= 10^6.
    let scaled: Vec<_> = monic
        .coeffs
        .iter()
        .map(|c| (c.numer() * (&lcm / c.denom())).to_i64().filter(|n| n.unsigned_abs() <= 1_000_000))
        .collect::<Option<_>>()?;
    let mut samples = Vec::new();
    let mut basis = vec![1];
    let mut remaining = 25_000;
    for x in [0, 1, -1, 2, -2, 3, -3].into_iter().take(1 + p.degree()? / 2) {
        let y = at(&scaled, x).unsigned_abs();
        if !(1..=1_000_000).contains(&y) {
            break;
        }
        let mut values = vec![];
        for d in positive_divisors(y) {
            values.push(d as i64);
            if x != 0 {
                values.push(-(d as i64));
            }
        }
        // The next basis is the current one times (X - x).
        let mut next = vec![0; basis.len() + 1];
        for (j, b) in basis.iter().enumerate() {
            next[j] -= x * b;
            next[j + 1] += b;
        }
        samples.push(Sample { x, values, basis });
        basis = next;
        if samples.len() >= 3 {
            if let Some(pair) = search(p, &scaled, &samples, &[], &mut remaining) {
                return Some(pair);
            }
        }
    }
    *complete = remaining > 0 && samples.len() > p.degree()? / 2;
    None
}

/// A polynomial's coefficients as whole numbers that share nothing, the first above zero.
fn whole_numbers(p: &Poly) -> Option<Vec<BigInt>> {
    let scale = p.coeffs.iter().fold(BigInt::from(1), |d, c| d.lcm(c.denom()));
    let mut whole: Vec<BigInt> = p.coeffs.iter().map(|c| c.numer() * (&scale / c.denom())).collect();
    let shared = whole.iter().fold(BigInt::from(0), |g, c| g.gcd(c));
    let sign = if whole.last()?.is_negative() { -shared } else { shared };
    for c in &mut whole {
        *c = &*c / &sign;
    }
    Some(whole)
}

/// The factors over the whole numbers of a polynomial with no repeated factor, each as a polynomial in its letter,
/// from the factoring that carries factors modulo a prime up (Zassenhaus's way). `None` past its work limit.
fn whole_factors(p: &Poly) -> Option<Vec<Poly>> {
    let mut found = super::zassenhaus::irreducibles(&whole_numbers(p)?)?;
    // In the order a book writes them: the lowest degree first, a factor with a root from the least root, and others
    // by their numbers from the first: (x + 1)(x - 1)(x^2 - x + 1)(x^2 + x + 1).
    found.sort_by(|a, b| {
        let from_top = |g: &Vec<BigInt>| g.iter().rev().cloned().collect::<Vec<_>>();
        a.len().cmp(&b.len()).then_with(|| if a.len() == 2 { from_top(b).cmp(&from_top(a)) } else { from_top(a).cmp(&from_top(b)) })
    });
    Some(found.into_iter().map(|g| Poly::new(p.var, g.into_iter().map(|c| Rational::new(c, BigInt::from(1)).expect("whole")).collect())).collect())
}

/// Whether a polynomial in one letter is shown to have no factor over the fractions: one of degree 1, or one a small
/// prime shows has no repeated factor and the factoring modulo a prime finds whole. `false` says only that it was not
/// shown.
pub(crate) fn has_no_factor(p: &Poly) -> bool {
    match p.degree() {
        Some(1) => true,
        Some(n) if n > 1 => whole_numbers(p).is_some_and(|w| {
            super::zassenhaus::surely_square_free(&w) && super::zassenhaus::irreducibles(&w).is_some_and(|g| g.len() == 1)
        }),
        _ => false,
    }
}

/// Rational factors with multiplicities. No numerical root estimates are used. The letter itself, a repeated factor
/// and a fraction root come out at any degree; what is left is split by a small search up to degree 16 and otherwise
/// factored modulo a prime and carried up, each factor divided out exactly.
pub(crate) fn rational_parts(p: &Poly) -> Result<Vec<Poly>,MathError> {
    let incomplete=||MathError::DomainError("Could not prove a complete factorization over the rationals within the work limit.".into());
    let mut todo=vec![p.clone()];
    let mut out=Vec::new();
    while let Some(p)=todo.pop(){
        let n=p.degree().ok_or_else(incomplete)?;
        if n==0{continue}
        if n==1{out.push(p);continue}
        if n>160 || p.coeffs.iter().any(|c|c.bits()>512){return Err(incomplete())}
        let large=n>16;
        let factor=if p.coeffs[0].is_zero() && large{
            // Past degree 16 each power of the letter comes off at once, by moving the coefficients down.
            let k=p.coeffs.iter().take_while(|c|c.is_zero()).count();
            out.extend(std::iter::repeat_n(Poly::variable(p.var),k));
            todo.push(Poly::new(p.var,p.coeffs[k..].to_vec()));
            continue;
        }else if p.coeffs[0].is_zero(){
            Some(Poly::variable(p.var))
        }else if n==2{
            let (a,b,c)=(&p.coeffs[2],&p.coeffs[1],&p.coeffs[0]);
            let disc=b.clone()*b.clone()-Rational::from_i64(4)*a.clone()*c.clone();
            if let Some(r)=disc.exact_sqrt(){
                let minus_root=(b.clone()+r).checked_div(&(Rational::from_i64(2)*a.clone()))?;
                Some(Poly::new(p.var,vec![minus_root,Rational::one()]))
            }else{None}
        }else{
            // A small prime shows most polynomials have no repeated factor before the longer division over fractions.
            let single=whole_numbers(&p).is_some_and(|w|super::zassenhaus::surely_square_free(&w));
            let repeated=if single{Poly::constant(p.var,Rational::one())}else{p.gcd(&p.derivative())?};
            if repeated.degree().unwrap_or(0)>0 {Some(repeated)}
            else{
                let monic=p.monic()?;
                let scale=monic.coeffs.iter().fold(BigInt::from(1),|d,c|d.lcm(c.denom()));
                // Every fraction root is tried only where its ends are small enough to list; past that the factoring
                // modulo a prime finds the factor it gives with the rest.
                let listed=scale<=BigInt::from(1_000_000) &&
                    (monic.coeffs[0].numer()*(&scale/monic.coeffs[0].denom())).abs()<=BigInt::from(1_000_000);
                let mut complete=false;
                if large{
                    // Past degree 16 every factor, a fraction root's too, comes from the factoring modulo a prime.
                    let found=whole_factors(&p).ok_or_else(incomplete)?;
                    out.extend(found);
                    continue;
                }else if let Some(root)=find_rational_root(&monic).filter(|_|listed){
                    Some(Poly::new(p.var,vec![-root,Rational::one()]))
                }else if n==3 && listed{None}
                else if let Some((f,_))=try_split(&monic,&mut complete).filter(|_|listed){Some(f)}
                else if complete && listed{None}
                else{
                    let found=whole_factors(&p).ok_or_else(incomplete)?;
                    if found.len()==1{None}else{
                        out.extend(found);
                        continue;
                    }
                }
            }
        };
        if let Some(f)=factor{
            let (q,r)=p.div_rem(&f)?;
            if !r.is_zero() || q.degree().unwrap_or(0)==0 || f.degree().unwrap_or(0)==0{return Err(incomplete())}
            todo.extend([q,f]);
        }else{out.push(p)}
    }
    if p.degree().is_some_and(|d| d >= 1) {
        crate::certified!(
            certify_product(p, &out),
            "polynomial factorization failed proved product check"
        );
    }
    Ok(out)
}

/// If p divides x^n - a, every zero is a rotation of an nth root of |a|.
/// Test the candidates in p itself, e.g. omit 1 for x⁴+x³+x²+x+1.
pub(super) fn from_binomial(p: &Poly) -> Result<Option<Vec<Value>>, MathError> {
    if !small(p) {
        return Ok(None);
    }
    let x = Poly::variable(p.var);
    let mut remainder = Poly::constant(p.var, Rational::one());
    for n in 1..=60 {
        remainder = remainder.mul(&x)?.div_rem(p)?.1;
        if remainder.coeffs.iter().any(|c| c.bits() > 256) {
            break;
        }
        if let [a] = remainder.coeffs.as_slice() {
            let radius = Exact::from_value(&Exact::nth_root(&a.abs(), n as u64)?)?;
            let phase = Rational::from_i64(if a.is_negative() { 180 } else { 0 });
            let mut candidates = vec![];
            rotations(&mut candidates, &radius, phase, n)?;
            let mut verified = vec![];
            for z in candidates {
                let t = Exact::from_value(&z)?;
                let mut value = Exact::rational(Rational::zero());
                for c in p.coeffs.iter().rev() {
                    value = value.mul(&t)?.add(&Exact::rational(c.clone()))?;
                }
                if value.is_zero() {
                    verified.push(z);
                }
            }
            return Ok((Some(verified.len()) == p.degree()).then_some(verified));
        }
    }
    Ok(None)
}
