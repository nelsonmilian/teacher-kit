//! The factors over the whole numbers of a polynomial in one letter of any degree up to 160, each exact: the
//! polynomial is factored modulo a small prime (Berlekamp's way), those factors are carried up to a modulus past the
//! largest number a factor can hold (Hensel's way, with Mignotte's bound), and products of them are tried by dividing
//! (Zassenhaus's way). Nothing is taken on trust: a polynomial with one factor modulo a prime has one over the whole
//! numbers, and every factor handed back divides exactly. A work limit is reached only as `None`, never as an answer.
use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, ToPrimitive, Zero};

/// Coefficients from the plain number up, the last one not zero; no coefficients at all is zero.
type Ints = Vec<BigInt>;
type Mods = Vec<u64>;

const MOST_DEGREE: usize = 160;
const MOST_TRIES: usize = 400_000;

fn trim<T: Zero>(mut v: Vec<T>) -> Vec<T> {
    while v.last().is_some_and(Zero::is_zero) {
        v.pop();
    }
    v
}

fn inverse(a: u64, p: u64) -> u64 {
    // Fermat: a^(p-2) is the inverse of a modulo a prime.
    let (mut base, mut e, mut out) = (a % p, p - 2, 1u64);
    while e > 0 {
        if e & 1 == 1 {
            out = out * base % p;
        }
        base = base * base % p;
        e >>= 1;
    }
    out
}

fn reduce(f: &[BigInt], p: u64) -> Mods {
    let m = BigInt::from(p);
    trim(f.iter().map(|c| c.mod_floor(&m).to_u64().unwrap_or(0)).collect())
}

fn mul_mod(a: &[u64], b: &[u64], p: u64) -> Mods {
    if a.is_empty() || b.is_empty() {
        return Vec::new();
    }
    let mut out = vec![0u64; a.len() + b.len() - 1];
    for (i, x) in a.iter().enumerate() {
        for (j, y) in b.iter().enumerate() {
            out[i + j] = (out[i + j] + x * y) % p;
        }
    }
    trim(out)
}

fn sub_mod(a: &[u64], b: &[u64], p: u64) -> Mods {
    let mut out = vec![0u64; a.len().max(b.len())];
    for (i, x) in a.iter().enumerate() {
        out[i] = *x;
    }
    for (i, y) in b.iter().enumerate() {
        out[i] = (out[i] + p - y) % p;
    }
    trim(out)
}

/// a = q·b + r modulo a prime, b not zero.
fn div_mod(a: &[u64], b: &[u64], p: u64) -> (Mods, Mods) {
    let mut left = a.to_vec();
    if left.len() < b.len() {
        return (Vec::new(), left);
    }
    let turn = inverse(*b.last().expect("a divisor that is not zero"), p);
    let mut q = vec![0u64; left.len() - b.len() + 1];
    while left.len() >= b.len() {
        let shift = left.len() - b.len();
        let times = left[left.len() - 1] * turn % p;
        q[shift] = times;
        for (i, c) in b.iter().enumerate() {
            left[shift + i] = (left[shift + i] + p - times * c % p) % p;
        }
        left = trim(left);
    }
    (trim(q), left)
}

/// The greatest polynomial both go into modulo a prime, with first number 1.
fn gcd_mod(a: &[u64], b: &[u64], p: u64) -> Mods {
    let (mut a, mut b) = (a.to_vec(), b.to_vec());
    while !b.is_empty() {
        let r = div_mod(&a, &b, p).1;
        a = b;
        b = r;
    }
    match a.last() {
        Some(&lead) => {
            let turn = inverse(lead, p);
            a.iter().map(|c| c * turn % p).collect()
        }
        None => a,
    }
}

/// s and t with s·g + t·h = 1 modulo a prime, for g and h that share no factor there.
fn bezout(g: &[u64], h: &[u64], p: u64) -> Option<(Mods, Mods)> {
    let (mut r0, mut r1) = (g.to_vec(), h.to_vec());
    let (mut s0, mut s1, mut t0, mut t1) = (vec![1u64], Vec::new(), Vec::new(), vec![1u64]);
    while !r1.is_empty() {
        let (q, r) = div_mod(&r0, &r1, p);
        let s2 = sub_mod(&s0, &mul_mod(&q, &s1, p), p);
        let t2 = sub_mod(&t0, &mul_mod(&q, &t1, p), p);
        (r0, r1, s0, s1, t0, t1) = (r1, r, s1, s2, t1, t2);
    }
    if r0.len() != 1 {
        return None;
    }
    let turn = inverse(r0[0], p);
    let scale = |v: Mods| trim(v.into_iter().map(|c| c * turn % p).collect());
    Some((scale(s0), scale(t0)))
}

/// The factors modulo a prime of a polynomial with first number 1 and no repeated factor there (Berlekamp's way): a
/// polynomial v with v^p = v modulo f splits f, each factor of f going into v − s for one number s, and there are as
/// many such v to find as f has factors.
fn berlekamp(f: &[u64], p: u64) -> Option<Vec<Mods>> {
    let n = f.len() - 1;
    let mut step = vec![1u64];
    for _ in 0..p {
        let mut shifted = vec![0u64];
        shifted.extend(step);
        step = div_mod(&shifted, f, p).1;
    }
    let mut rows = Vec::with_capacity(n);
    let mut power = vec![1u64];
    for _ in 0..n {
        rows.push(power.clone());
        power = div_mod(&mul_mod(&power, &step, p), f, p).1;
    }
    let mut table = vec![vec![0u64; n]; n];
    for (r, line) in table.iter_mut().enumerate() {
        for (c, cell) in line.iter_mut().enumerate() {
            let x = rows[c].get(r).copied().unwrap_or(0);
            *cell = (x + p - u64::from(r == c)) % p;
        }
    }
    let mut pivots = vec![None; n];
    let mut row = 0;
    for c in 0..n {
        let Some(at) = (row..n).find(|&r| table[r][c] != 0) else { continue };
        table.swap(at, row);
        let turn = inverse(table[row][c], p);
        let held: Vec<u64> = table[row].iter().map(|x| x * turn % p).collect();
        table[row] = held.clone();
        for (r, line) in table.iter_mut().enumerate() {
            let times = line[c];
            if r != row && times != 0 {
                for (k, x) in line.iter_mut().enumerate() {
                    *x = (*x + p - times * held[k] % p) % p;
                }
            }
        }
        pivots[c] = Some(row);
        row += 1;
    }
    let mut basis = Vec::new();
    for c in 0..n {
        if pivots[c].is_some() {
            continue;
        }
        let v: Mods = (0..n)
            .map(|k| match pivots[k] {
                _ if k == c => 1,
                Some(r) => (p - table[r][c]) % p,
                None => 0,
            })
            .collect();
        basis.push(trim(v));
    }
    let mut parts = vec![f.to_vec()];
    for v in &basis {
        if parts.len() >= basis.len() {
            break;
        }
        if v.len() < 2 {
            continue;
        }
        for s in 0..p {
            if parts.len() >= basis.len() {
                break;
            }
            let mut shifted = v.clone();
            shifted[0] = (shifted[0] + p - s) % p;
            let shifted = trim(shifted);
            let mut next = Vec::new();
            for u in parts {
                let g = if u.len() > 2 { gcd_mod(&u, &shifted, p) } else { Vec::new() };
                if g.len() > 1 && g.len() < u.len() {
                    let rest = div_mod(&u, &g, p).0;
                    next.push(g);
                    next.push(rest);
                } else {
                    next.push(u);
                }
            }
            parts = next;
        }
    }
    (parts.len() == basis.len()).then_some(parts)
}

fn modded(v: impl IntoIterator<Item = BigInt>, m: &BigInt) -> Ints {
    trim(v.into_iter().map(|c| c.mod_floor(m)).collect())
}

fn mul_big(a: &[BigInt], b: &[BigInt], m: &BigInt) -> Ints {
    if a.is_empty() || b.is_empty() {
        return Vec::new();
    }
    let mut out = vec![BigInt::zero(); a.len() + b.len() - 1];
    for (i, x) in a.iter().enumerate() {
        for (j, y) in b.iter().enumerate() {
            out[i + j] += x * y;
        }
    }
    modded(out, m)
}

fn add_big(a: &[BigInt], b: &[BigInt], m: &BigInt, sign: i8) -> Ints {
    let mut out = vec![BigInt::zero(); a.len().max(b.len())];
    for (i, x) in a.iter().enumerate() {
        out[i] += x;
    }
    for (i, y) in b.iter().enumerate() {
        if sign < 0 {
            out[i] -= y;
        } else {
            out[i] += y;
        }
    }
    modded(out, m)
}

/// a = q·b + r modulo m, b with first number 1.
fn div_big(a: &[BigInt], b: &[BigInt], m: &BigInt) -> (Ints, Ints) {
    let mut left = a.to_vec();
    if left.len() < b.len() {
        return (Vec::new(), left);
    }
    let mut q = vec![BigInt::zero(); left.len() - b.len() + 1];
    while left.len() >= b.len() {
        let shift = left.len() - b.len();
        let times = left[left.len() - 1].clone();
        for (i, c) in b.iter().enumerate() {
            left[shift + i] = (&left[shift + i] - &times * c).mod_floor(m);
        }
        q[shift] = times;
        left = trim(left);
    }
    (trim(q), left)
}

fn widen(v: &[u64]) -> Ints {
    v.iter().map(|&c| BigInt::from(c)).collect()
}

struct Pair {
    g: Ints,
    h: Ints,
    s: Ints,
    t: Ints,
}

/// f = g·h modulo m, with s·g + t·h = 1 there, carried up to the same modulo m·m (Hensel's step); h has first number 1.
fn lifted(f: &[BigInt], pair: Pair, m: &BigInt) -> Pair {
    let mm = m * m;
    let Pair { g, h, s, t } = pair;
    let e = add_big(&modded(f.iter().cloned(), &mm), &mul_big(&g, &h, &mm), &mm, -1);
    let (q, r) = div_big(&mul_big(&s, &e, &mm), &h, &mm);
    let g2 = add_big(&add_big(&g, &mul_big(&t, &e, &mm), &mm, 1), &mul_big(&q, &g, &mm), &mm, 1);
    let h2 = add_big(&h, &r, &mm, 1);
    let b = add_big(&add_big(&mul_big(&s, &g2, &mm), &mul_big(&t, &h2, &mm), &mm, 1), &[BigInt::one()], &mm, -1);
    let (c, d) = div_big(&mul_big(&s, &b, &mm), &h2, &mm);
    let s2 = add_big(&s, &d, &mm, -1);
    let t2 = add_big(&add_big(&t, &mul_big(&t, &b, &mm), &mm, -1), &mul_big(&c, &g2, &mm), &mm, -1);
    Pair { g: g2, h: h2, s: s2, t: t2 }
}

/// The factors of f modulo a prime carried up to the first modulus p, p², p⁴, … past the bound.
fn lifted_all(f: &[BigInt], parts: &[Mods], p: u64, bound: &BigInt) -> Option<Vec<Ints>> {
    let mut m = BigInt::from(p);
    if parts.len() == 1 {
        while &m <= bound {
            m = &m * &m;
        }
        return Some(vec![modded(f.iter().cloned(), &m)]);
    }
    let (left, right) = parts.split_at(parts.len() / 2);
    let product = |side: &[Mods]| side.iter().fold(vec![1u64], |all, part| mul_mod(&all, part, p));
    let (g, h) = (product(left), product(right));
    let (s, t) = bezout(&g, &h, p)?;
    let mut pair = Pair { g: widen(&g), h: widen(&h), s: widen(&s), t: widen(&t) };
    while &m <= bound {
        pair = lifted(f, pair, &m);
        m = &m * &m;
    }
    let mut out = lifted_all(&pair.g, left, p, bound)?;
    out.extend(lifted_all(&pair.h, right, p, bound)?);
    Some(out)
}

/// a divided by b over the whole numbers, b with first number 1, where it goes in exactly.
fn divide_exactly(a: &[BigInt], b: &[BigInt]) -> Option<Ints> {
    if a.len() < b.len() {
        return None;
    }
    let mut left = a.to_vec();
    let mut out = vec![BigInt::zero(); a.len() - b.len() + 1];
    for shift in (0..=a.len() - b.len()).rev() {
        let times = left[shift + b.len() - 1].clone();
        if !times.is_zero() {
            for (i, c) in b.iter().enumerate() {
                left[shift + i] -= &times * c;
            }
        }
        out[shift] = times;
    }
    left.iter().all(Zero::is_zero).then_some(out)
}

fn is_prime(p: u64) -> bool {
    p >= 2 && (2..).take_while(|i| i * i <= p).all(|i| p % i != 0)
}

/// Whether a polynomial of whole numbers is shown to have no repeated factor by a small prime that does not go into its
/// first number: a factor that repeats would repeat modulo that prime, where it and the slope would share it.
/// `false` says only that no such prime was found among the first few tried.
pub(super) fn surely_square_free(f: &[BigInt]) -> bool {
    let Some(lead) = f.last() else { return false };
    (2u64..200).filter(|&p| is_prime(p)).take(8).any(|p| {
        if lead.is_multiple_of(&BigInt::from(p)) {
            return false;
        }
        let here = reduce(f, p);
        let slope = trim((1..here.len()).map(|i| here[i] * (i as u64 % p) % p).collect::<Mods>());
        !slope.is_empty() && gcd_mod(&here, &slope, p).len() == 1
    })
}

/// The factors over the whole numbers of a polynomial with first number 1 and no repeated factor.
fn monic_factors(f: &[BigInt]) -> Option<Vec<Ints>> {
    let n = f.len() - 1;
    let mut best: Option<(u64, Vec<Mods>)> = None;
    let mut tried = 0;
    for p in (2u64..2000).filter(|&p| is_prime(p)) {
        if tried >= 5 {
            break;
        }
        let here = reduce(f, p);
        let slope = trim((1..here.len()).map(|i| here[i] * (i as u64 % p) % p).collect::<Mods>());
        // A prime where it has a repeated factor says nothing of its factors.
        if gcd_mod(&here, &slope, p).len() != 1 {
            continue;
        }
        let parts = berlekamp(&here, p)?;
        tried += 1;
        if parts.len() == 1 {
            // It cannot be factored modulo this prime, so it cannot be factored.
            return Some(vec![f.to_vec()]);
        }
        if best.as_ref().is_none_or(|(_, b)| parts.len() < b.len()) {
            best = Some((p, parts));
        }
    }
    let (p, parts) = best?;
    // No factor holds a number larger than this (Mignotte's bound), so past twice it a factor is read off whole.
    let bound = BigInt::from(2) * (BigInt::one() << n) * f.iter().map(|c| c.abs()).sum::<BigInt>();
    let mut pool = lifted_all(f, &parts, p, &bound)?;
    let mut m = BigInt::from(p);
    while m <= bound {
        m = &m * &m;
    }
    let half = &m / 2;
    let centred = |c: BigInt| if c > half { c - &m } else { c };
    let (mut left, mut found, mut tries) = (f.to_vec(), Vec::new(), 0usize);
    let mut size = 1;
    while 2 * size <= pool.len() {
        let mut pick: Option<Vec<usize>> = Some((0..size).collect());
        while let Some(chosen) = pick.take() {
            tries += 1;
            if tries > MOST_TRIES {
                return None;
            }
            let last = centred(chosen.iter().fold(BigInt::one(), |all, &at| (all * &pool[at][0]).mod_floor(&m)));
            let mut rest = None;
            // The plain number of a factor goes into the plain number of the whole, seen before anything is multiplied.
            if !last.is_zero() && left[0].is_multiple_of(&last) {
                let g: Ints = chosen
                    .iter()
                    .fold(vec![BigInt::one()], |all, &at| mul_big(&all, &pool[at], &m))
                    .into_iter()
                    .map(centred)
                    .collect();
                rest = divide_exactly(&left, &g).map(|r| (g, r));
            }
            if let Some((g, r)) = rest {
                found.push(g);
                left = r;
                pool = pool.into_iter().enumerate().filter(|(at, _)| !chosen.contains(at)).map(|(_, x)| x).collect();
                pick = (2 * size <= pool.len()).then(|| (0..size).collect());
                continue;
            }
            // The next choice of so many from the pool.
            let mut next = chosen;
            let mut at = size;
            while at > 0 && next[at - 1] == pool.len() - size + at - 1 {
                at -= 1;
            }
            if at > 0 {
                next[at - 1] += 1;
                for j in at..size {
                    next[j] = next[j - 1] + 1;
                }
                pick = Some(next);
            }
        }
        size += 1;
    }
    if left.len() > 1 {
        found.push(left);
    }
    Some(found)
}

/// The factors over the whole numbers of a polynomial of whole numbers that share nothing, the first above zero, with
/// no repeated factor, each of whole numbers that share nothing. With y for a·x, where a is the first number,
/// a^(n−1)·f is a polynomial in y with first number 1, and each factor of that, read with a·x for y again, is one of f.
/// `None` where the polynomial is past the work limit.
pub(super) fn irreducibles(whole: &[BigInt]) -> Option<Vec<Ints>> {
    let n = whole.len().checked_sub(1)?;
    if n > MOST_DEGREE || whole.iter().any(|c| c.bits() > 512) {
        return None;
    }
    if n < 2 {
        return Some(vec![whole.to_vec()]);
    }
    let lead = whole[n].clone();
    if !lead.is_positive() {
        return None;
    }
    let mut monic: Ints = (0..n).map(|i| &whole[i] * num_traits::pow(lead.clone(), n - 1 - i)).collect();
    monic.push(BigInt::one());
    let mut out = Vec::new();
    for g in monic_factors(&monic)? {
        let back: Ints = g.iter().enumerate().map(|(i, c)| c * num_traits::pow(lead.clone(), i)).collect();
        let shared = back.iter().fold(BigInt::zero(), |most, c| most.gcd(c));
        out.push(back.into_iter().map(|c| c / &shared).collect::<Ints>());
    }
    // They are multiplied back to see that they come to what was given.
    let product = out.iter().fold(vec![BigInt::one()], |all, g| {
        let mut next = vec![BigInt::zero(); all.len() + g.len() - 1];
        for (i, x) in all.iter().enumerate() {
            for (j, y) in g.iter().enumerate() {
                next[i + j] += x * y;
            }
        }
        next
    });
    let sign = if product.last().is_some_and(|c| c.is_negative()) { -BigInt::one() } else { BigInt::one() };
    (product.iter().map(|c| c * &sign).collect::<Ints>() == whole).then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ints(v: &[i64]) -> Ints {
        v.iter().map(|&c| BigInt::from(c)).collect()
    }

    #[test]
    fn a_polynomial_past_degree_16_comes_apart_into_its_factors() {
        // x^18 − 1 over the whole numbers: (x − 1)(x + 1)(x^2 + x + 1)(x^2 − x + 1)(x^6 + x^3 + 1)(x^6 − x^3 + 1).
        let mut f = vec![BigInt::from(-1)];
        f.extend(std::iter::repeat_n(BigInt::zero(), 17));
        f.push(BigInt::one());
        let mut degrees: Vec<usize> = irreducibles(&f).unwrap().iter().map(|g| g.len() - 1).collect();
        degrees.sort();
        assert_eq!(degrees, [1, 1, 2, 2, 6, 6]);
    }

    #[test]
    fn a_polynomial_with_one_factor_modulo_a_prime_is_kept_whole() {
        // x^48 + x^5 + 1 has no factor; neither has x^6 + x^5 + 1.
        let mut f = ints(&[1, 0, 0, 0, 0, 1]);
        f.extend(std::iter::repeat_n(BigInt::zero(), 42));
        f.push(BigInt::one());
        assert_eq!(irreducibles(&ints(&[1, 0, 0, 0, 0, 1, 1])).unwrap().len(), 1);
        assert_eq!(irreducibles(&f).unwrap(), [f]);
    }

    #[test]
    fn a_first_number_other_than_one_is_carried_through() {
        // (2x + 3)(3x^2 − x + 4) = 6x^3 + 7x^2 + 5x + 12.
        let mut found = irreducibles(&ints(&[12, 5, 7, 6])).unwrap();
        found.sort_by_key(|g| g.len());
        assert_eq!(found, [ints(&[3, 2]), ints(&[4, -1, 3])]);
    }
}
