use math_engine_core::{MathError, Rational, Value};
use num_traits::ToPrimitive;
use std::collections::BTreeMap;
use std::sync::OnceLock;

const MAX_CORNERS: usize = 128;
const MAX_REGULAR_SIDES: usize = 1000;
const MAX_INPUT_BITS: u64 = 2048;
const MAX_WORK_BITS: u64 = 65_536;
const MAX_NAME_LEN: usize = 256;

const POLYGONS: [&str; 10] = [
    "triangle",
    "quadrilateral",
    "pentagon",
    "hexagon",
    "heptagon",
    "octagon",
    "nonagon",
    "decagon",
    "hendecagon",
    "dodecagon",
];

const KNOWN_CLASSES: &[&str] = &[
    "polygon",
    "convex",
    "concave",
    "regular",
    "equilateral",
    "isosceles",
    "scalene",
    "acute",
    "right",
    "obtuse",
    "parallelogram",
    "rectangle",
    "rhombus",
    "square",
    "kite",
    "trapezoid",
    "isosceles trapezoid",
    "right trapezoid",
    "triangle",
    "quadrilateral",
    "pentagon",
    "hexagon",
    "heptagon",
    "octagon",
    "nonagon",
    "decagon",
    "hendecagon",
    "dodecagon",
    "regular polygon",
];

static SHAPE_KINDS: OnceLock<Result<Vec<ShapeData>, String>> = OnceLock::new();

#[derive(Clone, Debug, PartialEq, Eq)]
struct Pt {
    x: Rational,
    y: Rational,
}

#[derive(Clone, Debug)]
struct ShapeData {
    sides: usize,
    regular: bool,
    convex: bool,
    right: usize,
    acute: usize,
    obtuse: usize,
    parallel: usize,
    symmetry: usize,
    turns: usize,
    equal: bool,
    named: bool,
    lengths: Vec<Rational>,
    edges: Vec<Pt>,
}

struct QuadInfo {
    pairs: usize,
    equal: bool,
    right: usize,
    kite: bool,
    legs: bool,
}

fn err(msg: impl Into<String>) -> MathError {
    MathError::DomainError(msg.into())
}

fn check_bits(r: &Rational, limit: u64, context: &str) -> Result<(), MathError> {
    if r.bits() > limit {
        return Err(err(format!(
            "{context}: rational value exceeds precision limit."
        )));
    }
    Ok(())
}

fn int_val(n: usize) -> Value {
    Value::Rational(Rational::from_i64(n as i64))
}

fn rat_frac(num: i64, den: i64) -> Result<Rational, MathError> {
    Rational::from_i64(num).checked_div(&Rational::from_i64(den))
}

fn same_corner(a: &Pt, b: &Pt) -> bool {
    a.x == b.x && a.y == b.y
}

fn vec_of(a: &Pt, b: &Pt) -> Pt {
    Pt {
        x: b.x.clone() - a.x.clone(),
        y: b.y.clone() - a.y.clone(),
    }
}

fn dot(u: &Pt, v: &Pt) -> Rational {
    u.x.clone() * v.x.clone() + u.y.clone() * v.y.clone()
}

fn cross(u: &Pt, v: &Pt) -> Rational {
    u.x.clone() * v.y.clone() - u.y.clone() * v.x.clone()
}

fn sign(r: &Rational) -> i8 {
    if r.is_zero() {
        0
    } else if r.is_negative() {
        -1
    } else {
        1
    }
}

fn within(a: &Pt, b: &Pt, c: &Pt) -> bool {
    let (min_x, max_x) = if a.x <= b.x {
        (&a.x, &b.x)
    } else {
        (&b.x, &a.x)
    };
    let (min_y, max_y) = if a.y <= b.y {
        (&a.y, &b.y)
    } else {
        (&b.y, &a.y)
    };
    &c.x >= min_x && &c.x <= max_x && &c.y >= min_y && &c.y <= max_y
}

fn sides_cross(p: &Pt, q: &Pt, r: &Pt, s: &Pt) -> bool {
    let side = |a: &Pt, b: &Pt, c: &Pt| sign(&cross(&vec_of(a, b), &vec_of(a, c)));
    let d1 = side(r, s, p);
    let d2 = side(r, s, q);
    let d3 = side(p, q, r);
    let d4 = side(p, q, s);
    if d1 * d2 < 0 && d3 * d4 < 0 {
        return true;
    }
    (d1 == 0 && within(r, s, p))
        || (d2 == 0 && within(r, s, q))
        || (d3 == 0 && within(p, q, r))
        || (d4 == 0 && within(p, q, s))
}

fn mirrors_count(p: &[Pt]) -> Result<usize, MathError> {
    let n = p.len();
    let two = Rational::from_i64(2);
    let mut found = 0usize;
    for k in 0..n {
        let mut i = 0usize;
        while i < n && same_corner(&p[i], &p[(k + n - i) % n]) {
            i += 1;
        }
        if i == n {
            continue;
        }
        let a = &p[i];
        let b = &p[(k + n - i) % n];
        let normal = vec_of(a, b);
        let middle = Pt {
            x: (a.x.clone() + b.x.clone()).checked_div(&two)?,
            y: (a.y.clone() + b.y.clone()).checked_div(&two)?,
        };
        let size = dot(&normal, &normal);
        check_bits(&size, MAX_WORK_BITS, "Shape")?;
        if size.is_zero() {
            continue;
        }
        let mut ok = true;
        for j in 0..n {
            let q = &p[j];
            let t = (dot(&vec_of(&middle, q), &normal) * two.clone()).checked_div(&size)?;
            check_bits(&t, MAX_WORK_BITS, "Shape")?;
            let reflected = Pt {
                x: q.x.clone() - t.clone() * normal.x.clone(),
                y: q.y.clone() - t * normal.y.clone(),
            };
            if !same_corner(&reflected, &p[(k + n - j) % n]) {
                ok = false;
                break;
            }
        }
        if ok {
            found += 1;
        }
    }
    Ok(found)
}

fn turn_order(p: &[Pt]) -> Result<usize, MathError> {
    let n = p.len();
    let mut sum_x = Rational::zero();
    let mut sum_y = Rational::zero();
    for c in p {
        sum_x = sum_x + c.x.clone();
        sum_y = sum_y + c.y.clone();
        check_bits(&sum_x, MAX_WORK_BITS, "Shape")?;
        check_bits(&sum_y, MAX_WORK_BITS, "Shape")?;
    }
    let n_rat = Rational::from_i64(n as i64);
    let middle = Pt {
        x: sum_x.checked_div(&n_rat)?,
        y: sum_y.checked_div(&n_rat)?,
    };
    let u: Vec<Pt> = p.iter().map(|c| vec_of(&middle, c)).collect();
    let Some(u0) = u.first() else {
        return Ok(1);
    };
    let size = dot(u0, u0);
    check_bits(&size, MAX_WORK_BITS, "Shape")?;
    if size.is_zero() {
        return Ok(1);
    }
    let one = Rational::one();
    let mut count = 1usize;
    for s in 1..n {
        let w0 = &u[s];
        let a = dot(u0, w0).checked_div(&size)?;
        let b = cross(u0, w0).checked_div(&size)?;
        check_bits(&a, MAX_WORK_BITS, "Shape")?;
        check_bits(&b, MAX_WORK_BITS, "Shape")?;
        if a.clone() * a.clone() + b.clone() * b.clone() != one {
            continue;
        }
        let mut all_match = true;
        for j in 0..n {
            let src = &u[j];
            let dst = &u[(j + s) % n];
            let rx = src.x.clone() * a.clone() - src.y.clone() * b.clone();
            let ry = src.x.clone() * b.clone() + src.y.clone() * a.clone();
            if rx != dst.x || ry != dst.y {
                all_match = false;
                break;
            }
        }
        if all_match {
            count += 1;
        }
    }
    Ok(count)
}

fn shape_from_corners(p: Vec<Pt>) -> Result<ShapeData, MathError> {
    let n = p.len();
    if n < 3 {
        return Err(err("Shape needs at least 3 corners."));
    }
    if n > MAX_CORNERS {
        return Err(err(format!(
            "Shape has too many corners (at most {MAX_CORNERS})."
        )));
    }
    let mut edges = Vec::with_capacity(n);
    for i in 0..n {
        let next = (i + 1) % n;
        if same_corner(&p[i], &p[next]) {
            return Err(err(format!(
                "Shape: two corners in a row are the same point, {}, {}. Give each corner once.",
                p[i].x, p[i].y
            )));
        }
        let e = vec_of(&p[i], &p[next]);
        check_bits(&e.x, MAX_WORK_BITS, "Shape")?;
        check_bits(&e.y, MAX_WORK_BITS, "Shape")?;
        edges.push(e);
    }
    let mut twice = Rational::zero();
    for i in 0..n {
        twice = twice + cross(&p[i], &p[(i + 1) % n]);
        check_bits(&twice, MAX_WORK_BITS, "Shape")?;
    }
    let way = sign(&twice);
    if way == 0 {
        return Err(err("Shape: these corners enclose nothing."));
    }
    for i in 0..n {
        for j in (i + 2)..n {
            if i == 0 && j == n - 1 {
                continue;
            }
            if sides_cross(&p[i], &p[(i + 1) % n], &p[j], &p[(j + 1) % n]) {
                return Err(err(
                    "Shape: two sides of this shape cross. Give the corners in order round the shape.",
                ));
            }
        }
    }
    let mut acute = 0usize;
    let mut right = 0usize;
    let mut obtuse = 0usize;
    let mut reflex = 0usize;
    let mut angles: Vec<Option<Rational>> = Vec::with_capacity(n);
    for i in 0..n {
        let before = &edges[(i + n - 1) % n];
        let after = &edges[i];
        let turn = sign(&cross(before, after));
        if turn == 0 {
            return Err(err(format!(
                "Shape: the corner at {}, {} lies on a straight line between its neighbours, so it is no corner. Leave it out.",
                p[i].x, p[i].y
            )));
        }
        if turn != way {
            reflex += 1;
            angles.push(None);
            continue;
        }
        let inside = -dot(before, after);
        let kind = sign(&inside);
        if kind > 0 {
            acute += 1;
        } else if kind == 0 {
            if !before.x.is_zero() && !after.x.is_zero() {
                let m1 = before.y.checked_div(&before.x)?;
                let m2 = after.y.checked_div(&after.x)?;
                math_engine_core::certified!(
                    math_engine_core::school::geometry::check_line_rel(
                        math_engine_core::school::geometry::LineRel::Perpendicular,
                        &m1.to_ratio(),
                        &m2.to_ratio(),
                    ),
                    "shape right angle failed proved perpendicular check"
                );
            }
            right += 1;
        } else {
            obtuse += 1;
        }
        let denom = dot(before, before) * dot(after, after);
        let key =
            (inside.clone() * inside * Rational::from_i64(kind as i64)).checked_div(&denom)?;
        check_bits(&key, MAX_WORK_BITS, "Shape")?;
        angles.push(Some(key));
    }
    let mut lengths = Vec::with_capacity(n);
    for e in &edges {
        let len_sq = dot(e, e);
        check_bits(&len_sq, MAX_WORK_BITS, "Shape")?;
        lengths.push(len_sq);
    }
    let equal = match lengths.first() {
        Some(first) => lengths.iter().all(|l| l == first),
        None => false,
    };
    let same_angles = match angles.first() {
        Some(Some(first)) => angles.iter().all(|a| a.as_ref() == Some(first)),
        _ => false,
    };
    let regular = reflex == 0 && equal && same_angles;
    let mut parallel = 0usize;
    for i in 0..n {
        for k in (i + 1)..n {
            if cross(&edges[i], &edges[k]).is_zero() {
                if !edges[i].x.is_zero() && !edges[k].x.is_zero() {
                    let m1 = edges[i].y.checked_div(&edges[i].x)?;
                    let m2 = edges[k].y.checked_div(&edges[k].x)?;
                    math_engine_core::certified!(
                        math_engine_core::school::geometry::check_line_rel(
                            math_engine_core::school::geometry::LineRel::Parallel,
                            &m1.to_ratio(),
                            &m2.to_ratio(),
                        ),
                        "shape parallel sides failed proved parallel check"
                    );
                }
                parallel += 1;
            }
        }
    }
    let symmetry = mirrors_count(&p)?;
    let turns = turn_order(&p)?;
    let data = ShapeData {
        sides: n,
        regular,
        convex: reflex == 0,
        right,
        acute,
        obtuse,
        parallel,
        symmetry,
        turns,
        equal,
        named: false,
        lengths,
        edges,
    };
    if n == 3 {
        if let (Some(a), Some(b), Some(c)) = (
            data.lengths[0].exact_sqrt(),
            data.lengths[1].exact_sqrt(),
            data.lengths[2].exact_sqrt(),
        ) {
            let kind = if a == b && b == c {
                math_engine_core::school::shapes::TriangleKind::Equilateral
            } else if a == b || b == c || a == c {
                math_engine_core::school::shapes::TriangleKind::Isosceles
            } else {
                math_engine_core::school::shapes::TriangleKind::Scalene
            };
            math_engine_core::certified!(
                math_engine_core::school::shapes::check_triangle_class(
                    &a.to_ratio(),
                    &b.to_ratio(),
                    &c.to_ratio(),
                    kind,
                ),
                "shape triangle classification failed proved check"
            );
        }
    } else if n == 4 {
        let q = quad_of(&data);
        if q.pairs == 2 {
            let kind = if q.equal && q.right > 0 {
                math_engine_core::school::shapes::QuadKind::Square
            } else if q.right > 0 {
                math_engine_core::school::shapes::QuadKind::Rectangle
            } else {
                math_engine_core::school::shapes::QuadKind::Parallelogram
            };
            math_engine_core::certified!(
                math_engine_core::school::shapes::check_quad_class(
                    &p[0].x.to_ratio(),
                    &p[0].y.to_ratio(),
                    &p[1].x.to_ratio(),
                    &p[1].y.to_ratio(),
                    &p[2].x.to_ratio(),
                    &p[2].y.to_ratio(),
                    &p[3].x.to_ratio(),
                    &p[3].y.to_ratio(),
                    kind,
                ),
                "shape quad classification failed proved check"
            );
        }
    }
    Ok(data)
}

fn shape_regular(n: usize) -> ShapeData {
    ShapeData {
        sides: n,
        regular: true,
        convex: true,
        right: if n == 4 { 4 } else { 0 },
        acute: if n == 3 { 3 } else { 0 },
        obtuse: if n > 4 { n } else { 0 },
        parallel: if n % 2 == 1 { 0 } else { n / 2 },
        symmetry: n,
        turns: n,
        equal: true,
        named: true,
        lengths: Vec::new(),
        edges: Vec::new(),
    }
}

fn polygon_name(sides: usize) -> String {
    if (3..=12).contains(&sides) {
        POLYGONS[sides - 3].to_string()
    } else {
        format!("{sides}-gon")
    }
}

fn polygon_sides_of(word: &str) -> Option<usize> {
    if word == "undecagon" {
        return Some(11);
    }
    POLYGONS.iter().position(|&p| p == word).map(|idx| idx + 3)
}

fn quad_of(o: &ShapeData) -> QuadInfo {
    if o.named {
        return QuadInfo {
            pairs: 2,
            equal: true,
            right: 4,
            kite: true,
            legs: true,
        };
    }
    if let ([e0, e1, e2, e3], [l0, l1, l2, l3]) = (o.edges.as_slice(), o.lengths.as_slice()) {
        let p02 = cross(e0, e2).is_zero();
        let p13 = cross(e1, e3).is_zero();
        QuadInfo {
            pairs: usize::from(p02) + usize::from(p13),
            equal: o.equal,
            right: o.right,
            kite: (l0 == l1 && l2 == l3) || (l1 == l2 && l3 == l0),
            legs: if p02 && !p13 {
                l1 == l3
            } else if p13 && !p02 {
                l0 == l2
            } else {
                false
            },
        }
    } else {
        QuadInfo {
            pairs: 0,
            equal: false,
            right: 0,
            kite: false,
            legs: false,
        }
    }
}

fn trapezoid_way(
    q: &QuadInfo,
    inclusive: bool,
    exclusive: bool,
    definition: Option<&str>,
    name: &str,
) -> Result<bool, MathError> {
    if inclusive == exclusive {
        return Ok(inclusive);
    }
    match definition {
        Some("inclusive") => Ok(inclusive),
        Some("exclusive") => Ok(exclusive),
        _ => {
            let kind = if q.right > 0 && q.pairs == 2 {
                if q.equal {
                    "square"
                } else {
                    "rectangle"
                }
            } else if q.equal {
                "rhombus"
            } else {
                "parallelogram"
            };
            Err(err(format!(
                "Whether a {kind} is a {name} depends on the definition: by the inclusive one, a trapezoid has at least one pair of parallel sides, and it is; by the exclusive one, exactly one, and it is not. Say which your class uses, \"inclusive\" or \"exclusive\", after the name: .is(\"{name}\", \"inclusive\"), or always(\"parallelogram\", \"trapezoid\", \"exclusive\")."
            )))
        }
    }
}

fn is_isosceles(o: &ShapeData) -> bool {
    if o.sides != 3 {
        return false;
    }
    if o.named {
        return true;
    }
    match o.lengths.as_slice() {
        [l0, l1, l2] => l0 == l1 || l1 == l2 || l2 == l0,
        _ => false,
    }
}

fn eval_class(o: &ShapeData, class: &str, definition: Option<&str>) -> Result<bool, MathError> {
    Ok(match class {
        "polygon" => true,
        "convex" => o.convex,
        "concave" => !o.convex,
        "regular" | "regular polygon" => o.regular,
        "equilateral" => o.sides == 3 && o.equal,
        "isosceles" => is_isosceles(o),
        "scalene" => o.sides == 3 && !is_isosceles(o),
        "acute" => o.sides == 3 && o.acute == 3,
        "right" => o.sides == 3 && o.right == 1,
        "obtuse" => o.sides == 3 && o.obtuse == 1,
        "parallelogram" => o.sides == 4 && quad_of(o).pairs == 2,
        "rectangle" => {
            o.sides == 4 && {
                let q = quad_of(o);
                q.pairs == 2 && q.right > 0
            }
        }
        "rhombus" => o.sides == 4 && o.equal,
        "square" => {
            o.sides == 4 && {
                let q = quad_of(o);
                q.equal && q.right > 0
            }
        }
        "kite" => o.sides == 4 && quad_of(o).kite,
        "trapezoid" => {
            if o.sides != 4 {
                return Ok(false);
            }
            let q = quad_of(o);
            trapezoid_way(&q, q.pairs >= 1, q.pairs == 1, definition, "trapezoid")?
        }
        "isosceles trapezoid" => {
            if o.sides != 4 {
                return Ok(false);
            }
            let q = quad_of(o);
            trapezoid_way(
                &q,
                (q.pairs == 1 && q.legs) || (q.pairs == 2 && q.right > 0),
                q.pairs == 1 && q.legs,
                definition,
                "isosceles trapezoid",
            )?
        }
        "right trapezoid" => {
            if o.sides != 4 {
                return Ok(false);
            }
            let q = quad_of(o);
            trapezoid_way(
                &q,
                q.pairs >= 1 && q.right > 0,
                q.pairs == 1 && q.right > 0,
                definition,
                "right trapezoid",
            )?
        }
        other => match polygon_sides_of(other) {
            Some(sides) => o.sides == sides,
            None => false,
        },
    })
}

fn canonical_class(word: &str) -> Option<&'static str> {
    KNOWN_CLASSES.iter().copied().find(|&c| c == word)
}

fn singular_of(word: &str) -> Option<&'static str> {
    if let Some(c) = canonical_class(word) {
        return Some(c);
    }
    if word == "rhombi" {
        return Some("rhombus");
    }
    if word == "undecagon" || word == "undecagons" {
        return Some("hendecagon");
    }
    if let Some(stem) = word.strip_suffix("es") {
        if let Some(c) = canonical_class(stem) {
            return Some(c);
        }
    }
    if let Some(stem) = word.strip_suffix('s') {
        if let Some(c) = canonical_class(stem) {
            return Some(c);
        }
    }
    None
}

fn normalize_name(raw: &str) -> Result<String, MathError> {
    if raw.len() > MAX_NAME_LEN {
        return Err(err("Shape name is too long."));
    }
    let collapsed = raw
        .split_whitespace()
        .map(|w| w.to_ascii_lowercase())
        .collect::<Vec<_>>()
        .join(" ");
    let stripped = collapsed
        .strip_prefix("an ")
        .or_else(|| collapsed.strip_prefix("a "))
        .or_else(|| collapsed.strip_prefix("the "))
        .unwrap_or(&collapsed);
    Ok(stripped.to_string())
}

fn unknown_shape_error(name: &str) -> MathError {
    err(format!(
        "The kit does not know the shape \"{}\". It knows: {}, and a triangle by its sides and its angles together, as \"isosceles right triangle\".",
        name,
        KNOWN_CLASSES.join(", ")
    ))
}

fn class_words(name: &str) -> Result<Vec<&'static str>, MathError> {
    let text = normalize_name(name)?;
    if let Some(c) = canonical_class(&text) {
        return Ok(vec![c]);
    }
    let last = if let Some((prefix, tail)) = text.rsplit_once(' ') {
        let singular_tail = singular_of(tail).unwrap_or(tail);
        format!("{prefix} {singular_tail}")
    } else {
        singular_of(&text).unwrap_or(&text).to_string()
    };
    if let Some(c) = canonical_class(&last) {
        return Ok(vec![c]);
    }
    if text.is_empty() {
        return Err(unknown_shape_error(name));
    }
    let mut words = Vec::new();
    for part in last.split(' ') {
        match singular_of(part) {
            Some(c) => words.push(c),
            None => return Err(unknown_shape_error(name)),
        }
    }
    Ok(words)
}

fn validate_definition(definition: Option<&str>) -> Result<(), MathError> {
    match definition {
        None | Some("inclusive") | Some("exclusive") => Ok(()),
        Some(_) => Err(err(
            "The definition of a trapezoid is \"inclusive\", at least one pair of parallel sides, or \"exclusive\", exactly one.",
        )),
    }
}

fn shape_is(o: &ShapeData, name: &str, definition: Option<&str>) -> Result<bool, MathError> {
    validate_definition(definition)?;
    for word in class_words(name)? {
        if !eval_class(o, word, definition)? {
            return Ok(false);
        }
    }
    Ok(true)
}

fn shape_name(o: &ShapeData) -> String {
    if o.sides == 3 {
        return "triangle".to_string();
    }
    if o.sides != 4 {
        return polygon_name(o.sides);
    }
    let q = quad_of(o);
    let label = if q.pairs == 2 {
        if q.equal && q.right > 0 {
            "square"
        } else if q.right > 0 {
            "rectangle"
        } else if q.equal {
            "rhombus"
        } else {
            "parallelogram"
        }
    } else if q.pairs == 1 {
        "trapezoid"
    } else if q.kite {
        "kite"
    } else {
        "quadrilateral"
    };
    label.to_string()
}

fn parse_regular_name(raw: &str) -> Result<usize, MathError> {
    let text = normalize_name(raw)?;
    let text = text
        .strip_prefix("a ")
        .or_else(|| text.strip_prefix("an "))
        .unwrap_or(&text);
    let name = text.strip_prefix("regular ").unwrap_or(text);
    match name {
        "equilateral triangle" => return Ok(3),
        "square" => return Ok(4),
        _ => {
            if let Some(n) = crate::facts::sides(name).filter(|&n| n == 3 || n >= 5) {
                return Ok(n as usize);
            }
        }
    }
    Err(err(format!(
        "Shape cannot build \"{raw}\" without corners; give a list of corners, a side count (3..={MAX_REGULAR_SIDES}), or a regular polygon name such as \"square\", \"equilateral triangle\", or \"regular hexagon\"."
    )))
}

fn extract_corner(val: &Value) -> Result<Pt, MathError> {
    let (x, y) = match val {
        Value::Point(math_engine_core::Point { x, y }) => (x.clone(), y.clone()),
        Value::List(items) | Value::Tuple(items) => match items.as_slice() {
            [Value::Rational(x), Value::Rational(y)] => (x.clone(), y.clone()),
            _ => {
                return Err(err(
                    "Shape: each corner must be a point or a pair of two rational coordinates.",
                ))
            }
        },
        _ => {
            return Err(err(
                "Shape: each corner must be a point or a pair of two rational coordinates.",
            ))
        }
    };
    check_bits(&x, MAX_INPUT_BITS, "Shape")?;
    check_bits(&y, MAX_INPUT_BITS, "Shape")?;
    Ok(Pt { x, y })
}

fn build_shape(given: &Value) -> Result<ShapeData, MathError> {
    match given {
        Value::Rational(r) => {
            if !r.is_integer() {
                return Err(err(
                    "Shape: a regular polygon needs a whole number of sides.",
                ));
            }
            match r.numer().to_i64() {
                Some(n) if (3..=(MAX_REGULAR_SIDES as i64)).contains(&n) => {
                    Ok(shape_regular(n as usize))
                }
                _ => Err(err(format!(
                    "Shape: a regular polygon needs between 3 and {MAX_REGULAR_SIDES} sides."
                ))),
            }
        }
        Value::Text(s) => Ok(shape_regular(parse_regular_name(s)?)),
        Value::List(items) | Value::Tuple(items) => {
            if items.len() < 3 {
                return Err(err("Shape needs at least 3 corners."));
            }
            if items.len() > MAX_CORNERS {
                return Err(err(format!(
                    "Shape has too many corners (at most {MAX_CORNERS})."
                )));
            }
            let mut corners = Vec::with_capacity(items.len());
            for item in items {
                corners.push(extract_corner(item)?);
            }
            shape_from_corners(corners)
        }
        _ => Err(err(
            "Shape takes a list of corners, a whole number of sides, or a regular polygon name.",
        )),
    }
}

pub fn shape(given: &Value, query: Option<(&str, Option<&str>)>) -> Result<Value, MathError> {
    let o = build_shape(given)?;
    if let Some((kind, definition)) = query {
        return Ok(Value::Bool(shape_is(&o, kind, definition)?));
    }
    let mut out = BTreeMap::new();
    out.insert("sides".to_string(), int_val(o.sides));
    out.insert("name".to_string(), Value::Text(shape_name(&o)));
    out.insert("regular".to_string(), Value::Bool(o.regular));
    out.insert("convex".to_string(), Value::Bool(o.convex));
    out.insert("right".to_string(), int_val(o.right));
    out.insert("acute".to_string(), int_val(o.acute));
    out.insert("obtuse".to_string(), int_val(o.obtuse));
    out.insert("parallel".to_string(), int_val(o.parallel));
    out.insert("symmetry".to_string(), int_val(o.symmetry));
    out.insert("turns".to_string(), int_val(o.turns));
    if o.sides == 3 {
        let by_sides = if o.equal {
            "equilateral"
        } else if is_isosceles(&o) {
            "isosceles"
        } else {
            "scalene"
        };
        let by_angles = if o.right > 0 {
            "right"
        } else if o.obtuse > 0 {
            "obtuse"
        } else {
            "acute"
        };
        out.insert("bySides".to_string(), Value::Text(by_sides.to_string()));
        out.insert("byAngles".to_string(), Value::Text(by_angles.to_string()));
    }
    Ok(Value::Record(out))
}

fn int_poly(coords: &[(i64, i64)]) -> Result<ShapeData, MathError> {
    let pts = coords
        .iter()
        .map(|&(x, y)| Pt {
            x: Rational::from_i64(x),
            y: Rational::from_i64(y),
        })
        .collect();
    shape_from_corners(pts)
}

fn build_shape_kinds() -> Result<Vec<ShapeData>, MathError> {
    let int_lists: &[&[(i64, i64)]] = &[
        &[(0, 0), (2, 0), (2, 2), (0, 2)],
        &[(0, 0), (4, 0), (4, 2), (0, 2)],
        &[(0, 0), (5, 0), (8, 4), (3, 4)],
        &[(0, 0), (4, 0), (5, 2), (1, 2)],
        &[(0, 0), (6, 0), (4, 2), (1, 2)],
        &[(0, 0), (6, 0), (5, 2), (1, 2)],
        &[(0, 0), (6, 0), (3, 2), (0, 2)],
        &[(0, 2), (1, 0), (0, -3), (-1, 0)],
        &[(0, 3), (2, -1), (0, 1), (-2, -1)],
        &[(0, 0), (3, -3), (7, 1), (1, 3)],
        &[(0, 0), (5, 0), (4, 3), (1, 4)],
        &[(0, 0), (4, 0), (1, 1), (0, 4)],
        &[(0, 0), (5, 0), (4, 3), (0, 2)],
        &[(0, 0), (4, 0), (2, 5)],
        &[(0, 0), (2, 0), (0, 2)],
        &[(0, 0), (6, 0), (3, 1)],
        &[(0, 0), (6, 0), (2, 4)],
        &[(0, 0), (3, 0), (0, 4)],
        &[(0, 0), (5, 0), (7, 2)],
        &[(0, 0), (4, 0), (5, 3), (2, 5), (-1, 3)],
        &[(0, 0), (4, 0), (4, 4), (2, 1), (0, 4)],
        &[(0, 0), (3, 0), (5, 2), (4, 5), (1, 5), (-1, 2)],
        &[(0, 0), (4, 0), (4, 3), (3, 1), (1, 1), (0, 3)],
    ];
    let mut kinds = Vec::with_capacity(int_lists.len() + 11);
    for poly in int_lists {
        kinds.push(int_poly(poly)?);
    }
    kinds.push(shape_from_corners(vec![
        Pt {
            x: Rational::from_i64(0),
            y: Rational::from_i64(0),
        },
        Pt {
            x: Rational::from_i64(3),
            y: Rational::from_i64(-3),
        },
        Pt {
            x: Rational::from_i64(7),
            y: Rational::from_i64(1),
        },
        Pt {
            x: rat_frac(51, 25)?,
            y: rat_frac(93, 25)?,
        },
    ])?);
    for n in 3..13 {
        kinds.push(shape_regular(n));
    }
    Ok(kinds)
}

fn shape_kinds() -> Result<&'static [ShapeData], MathError> {
    let cached = SHAPE_KINDS.get_or_init(|| {
        build_shape_kinds().map_err(|_| "failed to initialize reference shapes".to_string())
    });
    match cached {
        Ok(list) => Ok(list.as_slice()),
        Err(msg) => Err(err(msg.clone())),
    }
}

fn word_language<'a>(value: &'a str, doing: &str) -> Result<&'a str, MathError> {
    match value {
        "en" | "es" => Ok(value),
        _ => Err(err(format!(
            "{doing} gives its words in \"en\" or \"es\". In another language the check holds its own words."
        ))),
    }
}

fn verdict_of(seen_yes: bool, seen_no: bool, language: &str) -> &'static str {
    let words = if language == "es" {
        ["siempre", "a veces", "nunca"]
    } else {
        ["always", "sometimes", "never"]
    };
    if seen_yes && seen_no {
        words[1]
    } else if seen_yes {
        words[0]
    } else {
        words[2]
    }
}

pub fn always(args: &[Value]) -> Result<Value, MathError> {
    let (kind, of, rest) = match args {
        [Value::Text(kind), Value::Text(of), rest @ ..] => (kind.as_str(), of.as_str(), rest),
        _ => {
            return Err(err(
                "always takes two kinds of shape, as always(\"square\", \"rhombus\"): whether every square is a rhombus.",
            ))
        }
    };
    let (definition, language) = match rest {
        [] => (None, "en"),
        [Value::Text(a)] => {
            if a == "en" || a == "es" {
                (None, a.as_str())
            } else {
                (Some(a.as_str()), "en")
            }
        }
        [Value::Text(def), Value::Text(lang)] => (Some(def.as_str()), lang.as_str()),
        [_] | [_, _] => {
            return Err(err(
                "always expects text for an optional trapezoid definition (\"inclusive\" or \"exclusive\") and language (\"en\" or \"es\").",
            ))
        }
        _ => {
            return Err(err(
                "always takes two kinds of shape, plus an optional trapezoid definition and language.",
            ))
        }
    };
    let lang = word_language(language, "always")?;
    validate_definition(definition)?;
    let kinds = shape_kinds()?;
    let mut members = Vec::new();
    for o in kinds {
        if shape_is(o, kind, definition)? {
            members.push(o);
        }
    }
    if members.is_empty() {
        return Err(err(format!("always: no shape is a {kind}.")));
    }
    let mut seen_yes = false;
    let mut seen_no = false;
    for o in members {
        if shape_is(o, of, definition)? {
            seen_yes = true;
        } else {
            seen_no = true;
        }
    }
    Ok(Value::Verdict(
        verdict_of(seen_yes, seen_no, lang).to_string(),
    ))
}
