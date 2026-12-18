use super::*;
use std::fmt;

fn fraction(top: String, bottom: String, tex: bool) -> String {
    if tex {
        format!(r"\frac{{{top}}}{{{bottom}}}")
    } else {
        format!("({top})/({bottom})")
    }
}

fn exponent(base: &str, p: &Rational, tex: bool) -> String {
    if p.is_one() {
        return base.into();
    }
    if tex {
        format!("{base}^{{{}}}", p.format_latex(false))
    } else if p.is_integer() {
        format!("{base}^{p}")
    } else {
        format!("{base}^({p})")
    }
}

fn log(arg: &str, p: &Rational, tex: bool) -> String {
    if tex {
        format!("{} {arg}", exponent(r"\ln", p, true))
    } else {
        exponent(&format!("ln({arg})"), p, false)
    }
}

// Recombine a linear sum of prime logs where it makes the key shorter: ln 2 + 2 ln 3 is ln 18, and 3 ln 2 is ln 8.
// Where that one log is of a fraction, the number the logs share stays in front, so the fraction is short: 5 ln 5 −
// 5 ln 2 is 5 ln(5/2), and not ln(3125/32).
fn log_argument(sum: &Sum) -> Option<(BigInt, Rational)> {
    if sum.is_empty() {
        return None;
    }
    let mut share = BigInt::from(0);
    for (p, c) in sum {
        let [(Atom::Ln(_), k)] = p.powers.as_slice() else {
            return None;
        };
        if p.imag || !k.is_one() || !c.is_integer() {
            return None;
        }
        share = share.gcd(c.numer());
    }
    // Logs all below zero are written one at a time, -3 ln 2; logs all above zero are one log of a whole number, ln 8.
    if sum.iter().all(|(_, c)| c.is_negative()) {
        return None;
    }
    if sum.iter().all(|(_, c)| !c.is_negative()) {
        share = BigInt::one();
    }
    let mut arg = Rational::one();
    for (p, c) in sum {
        let [(Atom::Ln(n), _)] = p.powers.as_slice() else {
            return None;
        };
        let power = (c.numer() / &share).to_i32()?;
        if power.unsigned_abs() > 64 {
            return None;
        }
        arg = arg * integer(*n).pow_i32(power).ok()?;
        if arg.bits() > 128 {
            return None;
        }
    }
    Some((share, arg))
}

fn root(index: u32, n: &str, tex: bool) -> String {
    match (tex, index) {
        (true, 2) => format!(r"\sqrt{{{n}}}"),
        (true, _) => format!(r"\sqrt[{index}]{{{n}}}"),
        (_, 2) if n.contains('π') => format!("√({n})"),
        (_, _) if n.contains('π') => format!("√[{index}]{{{n}}}"),
        (_, 2) => format!("√{n}"),
        (_, 3) => format!("∛{n}"),
        (_, 4) => format!("∜{n}"),
        _ => format!("√[{index}]{{{n}}}"),
    }
}

fn term(p: &Product, c: &Rational, tex: bool) -> String {
    let mut parts = vec![];
    let mut roots = BTreeMap::<u32, BigInt>::new();
    let mut pi_root = None;
    let mut logs = vec![];
    let mut nested = vec![];
    for (a, k) in &p.powers {
        match a {
            Atom::Prime(n) => {
                let index = k.denom().to_u32().expect("bounded root");
                let radicand = BigInt::from(*n).pow(k.numer().to_u32().expect("reduced prime exponent"));
                *roots.entry(index).or_insert_with(BigInt::one) *= radicand;
            }
            Atom::Pi => {
                let symbol = if tex { r"\pi" } else { "π" };
                let (whole, rem) = k.numer().div_mod_floor(k.denom());
                if whole != BigInt::from(0) {
                    parts.push(exponent(symbol, &Rational::new(whole, BigInt::one()).unwrap(), tex));
                }
                if !k.is_integer() {
                    let index = k.denom().to_u32().expect("bounded root");
                    let power = Rational::new(rem, BigInt::one()).unwrap();
                    pi_root = Some((index, exponent(symbol, &power, tex)));
                }
            }
            Atom::Radicand(v) => nested.push((v.as_ref(), k)),
            Atom::E => parts.push(exponent("e", k, tex)),
            Atom::Ln(n) => logs.push(log(&n.to_string(), k, tex)),
            Atom::LnPi => logs.push(log(if tex { r"\pi" } else { "π" }, k, tex)),
            Atom::Logarithm(x) => {
                let arg=x.render(tex);
                if tex{logs.push(format!("{}({arg})",exponent(r"\ln",k,true)))}
                else{logs.push(log(&arg,k,false))}
            }
        }
    }
    if p.imag {
        parts.push("i".to_string());
    }
    if let Some((index, mut inside)) = pi_root {
        if let Some(n) = roots.remove(&index) {
            inside = format!("{n}{inside}");
        }
        parts.push(root(index, &inside, tex));
    }
    for (x, k) in nested {
        // Group √a · √(b+c√d) as a single radical when possible.
        let index = k.denom().to_u32().expect("bounded root");
        let scaled = roots
            .get(&index)
            .filter(|_| k.numer().is_one())
            .and_then(|n| Rational::new(n.clone(), BigInt::one()).ok())
            .and_then(|a| x.scale(&a).ok());
        if scaled.is_some() {
            roots.remove(&index);
        }
        let v = scaled.as_ref().unwrap_or(x);
        let inside = v.render(tex);
        let radical = if index == 2 && !tex {
            format!("√({inside})")
        } else if !tex {
            format!("√[{index}]{{{inside}}}")
        } else {
            root(index, &inside, tex)
        };
        if k.numer().is_one() {
            parts.push(radical);
        } else {
            parts.push(exponent(
                &format!("({radical})"),
                &Rational::new(k.numer().clone(), BigInt::one()).unwrap(),
                tex,
            ));
        }
    }
    for (n, r) in roots {
        parts.push(root(n, &r.to_string(), tex));
    }
    parts.extend(logs);
    if parts.is_empty() {
        return if tex { c.format_latex(false) } else { c.to_string() };
    }
    let mut top = if c.numer().is_one() { String::new() } else { c.numer().to_string() };
    // A space after a control word and between powers prevents strings
    // such as \pie or π^2e from changing the expression being printed.
    top.push_str(&parts.join(if tex { " " } else { "·" }));
    if c.denom().is_one() {
        top
    } else if tex {
        fraction(top, c.denom().to_string(), true)
    } else {
        format!("{top} / {}", c.denom())
    }
}

fn render(sum: &Sum, tex: bool) -> String {
    if sum.is_empty() {
        return "0".into();
    }
    if let Some((share, arg)) = log_argument(sum) {
        let front = if share.is_one() { String::new() } else { share.to_string() };
        if arg.is_integer() {
            return format!("{front}{}", log(&arg.to_string(), &Rational::one(), tex));
        } else if !arg.numer().is_one() {
            return if tex { format!(r"{front}\ln({})", arg.format_latex(false)) } else { format!("{front}ln({arg})") };
        }
    }
    // The terms in the order a book writes them: the real part before the imaginary, -2 + πi; the highest power of π
    // and e first, as in a polynomial, π³ − 4π and π² + 1; and no minus to open where a real term above zero can,
    // 3 − π² and e − 1.
    let mut ordered: Vec<_> = sum.iter().collect();
    let degree = |p: &Product| {
        p.powers.iter().filter(|(a, _)| matches!(a, Atom::Pi | Atom::E)).fold(Rational::zero(), |d, (_, k)| d + k.clone())
    };
    ordered.sort_by(|(a, _), (b, _)| a.imag.cmp(&b.imag).then_with(|| degree(b).cmp(&degree(a))));
    if ordered.first().is_some_and(|(_, c)| c.is_negative()) {
        if let Some(at) = ordered.iter().position(|(p, c)| !p.imag && !c.is_negative()) {
            let first = ordered.remove(at);
            ordered.insert(0, first);
        }
    }
    let mut out = String::new();
    for (p, c) in ordered {
        if c.is_negative() {
            out.push_str(if out.is_empty() { "-" } else { " - " });
        } else if !out.is_empty() {
            out.push_str(" + ");
        }
        out.push_str(&term(p, &c.abs(), tex));
    }
    out
}

impl Exact {
    // Keep repeated radicals outside parentheses. Expanding each of
    // them across every term can turn a short quotient into pages of TeX.
    fn factored(&self, tex: bool) -> Option<String> {
        let (factors, denominator) = self.conjugates()?;
        let mut scale = Rational::one().checked_div(&denominator).ok()?;
        let mut parts = vec![];
        let mut combined = unit();
        let mut kept = vec![];
        // Combine the smaller factors first. Their product can have a
        // common integer coefficient to cancel with the denominator.
        for factor in std::iter::once(&self.num).chain(&factors) {
            if factor.len() == 1
                || factor
                    .iter()
                    .any(|(p, _)| p.powers.iter().any(|(a, _)| matches!(a,Atom::Radicand(r) if r.depth()>0)))
            {
                kept.push(factor);
            } else {
                combined = mul(&combined, factor).ok()?;
            }
        }
        for piece in kept.into_iter().chain(std::iter::once(&combined)) {
            let mut n = BigInt::from(0);
            let mut d = BigInt::one();
            for (_, c) in piece {
                n = n.gcd(c.numer());
                d = d.lcm(c.denom());
                if d.bits() > 128 {
                    return None;
                }
            }
            if piece.first()?.1.is_negative() {
                n = -n;
            }
            let common = Rational::new(n, d).ok()?;
            scale = scale * common.clone();
            let primitive = mul(piece, &scalar(Rational::one().checked_div(&common).ok()?)).ok()?;
            if is_unit(&primitive) {
                continue;
            }
            let text = render(&primitive, tex);
            parts.push(if primitive.len() > 1 { format!("({text})") } else { text });
        }
        if parts.is_empty() {
            return None;
        }
        let sign = if scale.is_negative() { "-" } else { "" };
        let coefficient =
            if scale.abs().numer().is_one() { String::new() } else { scale.abs().numer().to_string() };
        let top = format!("{sign}{coefficient}{}", parts.join(if tex { " " } else { "·" }));
        if scale.denom().is_one() {
            Some(top)
        } else {
            Some(fraction(top, scale.denom().to_string(), tex))
        }
    }

    fn render(&self, tex: bool) -> String {
        if is_unit(&self.den) {
            return render(&self.num, tex);
        }
        if self.depth() > 1 && self.den.len() == 1 && self.num.len() == 1 {
            if let Some(key) = self.factored(tex) {
                return key;
            }
        }
        // Clear fractional coefficients in the numerator and denominator
        // together, so (√2/2)/√π prints as √2/(2√π).
        let mut common = BigInt::one();
        for (_, c) in self.num.iter().chain(&self.den) {
            common = common.lcm(c.denom());
            if common.bits() > 128 {
                break;
            }
        }
        if !common.is_one() && common.bits() <= 128 {
            let scale = scalar(Rational::new(common, BigInt::one()).unwrap());
            if let (Ok(top), Ok(bottom)) = (mul(&self.num, &scale), mul(&self.den, &scale)) {
                return fraction(render(&top, tex), render(&bottom, tex), tex);
            }
        }
        fraction(render(&self.num, tex), render(&self.den, tex), tex)
    }

    pub fn format_latex(&self) -> String {
        self.render(true)
    }
}

impl fmt::Display for Exact {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.render(false))
    }
}
