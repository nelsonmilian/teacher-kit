//! Bilingual classroom vocabulary for the discrete facts used by a check.
use super::classroom::{error, language, number, text};
use math_engine_core::{MathError, Value};
use num_traits::ToPrimitive;

/// What a check that only writes a fact down, as `known(6)` for a hexagon's sides, is told besides: a fact the math
/// engine knows is looked up, and so is checked. Empty where the check marks nothing known.
pub fn looked_up_facts(pieces: &[crate::Piece]) -> &'static str {
    if pieces.iter().any(|p| p.word() == Some("known")) {
        " A fact the math engine knows is looked up, and so is checked: sides(\"hexagon\"), solid(\"cube\").faces, \
         coin(\"dime\"), Amount(1, \"week\").to(\"days\")."
    } else {
        ""
    }
}
use std::collections::BTreeMap;

const POLYGONS: [(&str, &str); 10] = [
    ("triangle", "triángulo"),
    ("quadrilateral", "cuadrilátero"),
    ("pentagon", "pentágono"),
    ("hexagon", "hexágono"),
    ("heptagon", "heptágono"),
    ("octagon", "octágono"),
    ("nonagon", "eneágono"),
    ("decagon", "decágono"),
    ("hendecagon", "endecágono"),
    ("dodecagon", "dodecágono"),
];
/// Shapes named for what they are, in English and in Spanish, with how many sides each has.
const NAMED_SIDES: [(&str, &str, i64); 9] = [
    ("square", "cuadrado", 4),
    ("rectangle", "rectángulo", 4),
    ("rhombus", "rombo", 4),
    ("parallelogram", "paralelogramo", 4),
    ("trapezoid", "trapecio", 4),
    ("kite", "cometa", 4),
    ("circle", "círculo", 0),
    ("oval", "óvalo", 0),
    ("ellipse", "elipse", 0),
];
pub(crate) fn sides(s: &str) -> Option<i64> {
    match s {
        "octógono" => return Some(8),
        "nonágono" => return Some(9),
        _ => {}
    }
    if let Some((.., n)) = NAMED_SIDES.iter().find(|(en, es, _)| s == *en || s == *es) {
        return Some(*n);
    }
    Some(3 + POLYGONS.iter().position(|(en, es)| s == *en || s == *es)? as i64)
}
/// Coins by what they are called or what is written on them, with what each is worth in cents.
const COINS: [(&str, i64); 22] = [
    ("penny", 1),
    ("nickel", 5),
    ("dime", 10),
    ("quarter", 25),
    ("half dollar", 50),
    ("dollar", 100),
    ("1c", 1),
    ("2c", 2),
    ("5c", 5),
    ("10c", 10),
    ("20c", 20),
    ("50c", 50),
    ("€1", 100),
    ("€2", 200),
    ("1p", 1),
    ("2p", 2),
    ("5p", 5),
    ("10p", 10),
    ("20p", 20),
    ("50p", 50),
    ("£1", 100),
    ("£2", 200),
];
fn coin(s: &str) -> Option<i64> {
    let s = match s {
        "pennies" => "penny",
        "dollar coin" => "dollar",
        other => other,
    };
    COINS.iter().find(|(name, _)| *name == s).map(|(_, cents)| *cents)
}
/// Solids by their names in English and then Spanish, with their flat faces, edges and corners. A solid with a curved
/// surface has no edges here: books do not agree on them.
const SOLIDS: [(&[&str], i64, i64, i64); 9] = [
    (&["cube", "cubo"], 6, 12, 8),
    (&["rectangular prism", "cuboid", "box", "prisma rectangular", "caja"], 6, 12, 8),
    (&["tetrahedron", "tetraedro"], 4, 6, 4),
    (&["octahedron", "octaedro"], 8, 12, 6),
    (&["dodecahedron", "dodecaedro"], 12, 30, 20),
    (&["icosahedron", "icosaedro"], 20, 30, 12),
    (&["cylinder", "cilindro"], 2, 0, 0),
    (&["cone", "cono"], 1, 0, 0),
    (&["sphere", "esfera", "ball"], 0, 0, 0),
];
/// The bases a prism or a pyramid is named for, in English and then Spanish, and how many sides each has.
const BASES: [(&[&str], i64); 5] = [
    (&["triangular"], 3),
    (&["square", "cuadrada", "cuadrangular"], 4),
    (&["pentagonal"], 5),
    (&["hexagonal"], 6),
    (&["octagonal"], 8),
];
fn solid(s: &str) -> Option<Value> {
    let (flat, edges, corners) = match SOLIDS.iter().find(|(names, ..)| names.contains(&s)) {
        Some((_, flat, edges, corners)) => (*flat, *edges, *corners),
        None => {
            let prism = s
                .strip_suffix(" prism")
                .or_else(|| s.strip_prefix("prisma "));
            let base = prism
                .or_else(|| s.strip_suffix(" pyramid"))
                .or_else(|| s.strip_prefix("pirámide "))?;
            let (_, n) = BASES.iter().find(|(names, _)| names.contains(&base))?;
            if prism.is_some() {
                (n + 2, 3 * n, 2 * n)
            } else {
                (n + 1, 2 * n, n + 1)
            }
        }
    };
    let mut info = std::collections::BTreeMap::from([
        ("flat".to_owned(), number(flat)),
        ("curved".to_owned(), number(i64::from(edges == 0))),
        ("rolls".to_owned(), Value::Bool(edges == 0)),
    ]);
    // Textbooks disagree on the faces, edges and corners of a curved solid, so it gives its flat and curved faces.
    for (part, count) in [("faces", flat), ("edges", edges), ("vertices", corners)] {
        let known = if edges > 0 {
            number(count)
        } else {
            crate::models::withheld(format!(
                r#"Books do not agree on the {part} of a {s}. solid("{s}").flat is how many flat faces it has, {flat}, and .curved how many curved, 1."#
            ))
        };
        info.insert(part.into(), known);
    }
    Some(Value::Record(info))
}
/// The names a lookup knows, for a refusal that lists them.
fn known_names(name: &str) -> String {
    let list = |names: Vec<&str>| names.join(", ");
    match name {
        "sides" => format!(
            "{}, {}, or the same name in Spanish, as hexágono",
            list(POLYGONS.iter().map(|p| p.0).collect()),
            list(NAMED_SIDES.iter().map(|p| p.0).collect())
        ),
        "coin" => list(COINS.iter().map(|c| c.0).collect()),
        "solid" => {
            let bases = BASES.iter().map(|b| b.0[0]).collect::<Vec<_>>();
            format!(
                "{}, a {} or {} prism or pyramid, or the same name in Spanish, as cubo",
                list(SOLIDS.iter().map(|s| s.0[0]).collect()),
                list(bases[..bases.len() - 1].to_vec()),
                bases[bases.len() - 1]
            )
        }
        _ => list(SECTIONS.iter().map(|s| s.0[0]).collect()),
    }
}
/// What a cut through each solid leaves: level with the base, square to the base through the middle, and slanted
/// where that leaves one shape wherever it runs.
const SECTIONS: [(&[&str], &str, &str, &str); 18] = [
    (&["cylinder"], "circle", "rectangle", "ellipse"),
    (&["cone"], "circle", "triangle", "ellipse"),
    (&["frustum"], "circle", "trapezoid", "ellipse"),
    (&["sphere"], "circle", "circle", "circle"),
    (&["hemisphere"], "circle", "semicircle", ""),
    (&["cube"], "square", "square", ""),
    (&["rectangular prism", "box", "cuboid"], "rectangle", "rectangle", ""),
    (&["triangular prism", "prism"], "triangle", "rectangle", ""),
    (&["pentagonal prism"], "pentagon", "rectangle", ""),
    (&["hexagonal prism"], "hexagon", "rectangle", ""),
    (&["octagonal prism"], "octagon", "rectangle", ""),
    (&["trapezoidal prism"], "trapezoid", "rectangle", ""),
    (&["triangular pyramid"], "triangle", "triangle", ""),
    (&["square pyramid", "pyramid"], "square", "triangle", ""),
    (&["rectangular pyramid"], "rectangle", "triangle", ""),
    (&["pentagonal pyramid"], "pentagon", "triangle", ""),
    (&["hexagonal pyramid"], "hexagon", "triangle", ""),
    (&["octagonal pyramid"], "octagon", "triangle", ""),
];
/// The shape a cut through a known solid leaves, or the ways it can be cut where it is not cut one of them.
fn section(s: &str, how: &str, es: bool) -> Result<Value, MathError> {
    let (parallel, across, slant) = SECTIONS
        .iter()
        .find(|(names, ..)| names.contains(&s))
        .map(|(_, a, b, c)| (*a, *b, *c))
        .ok_or_else(|| error(&format!(r#"cut does not know "{s}". It knows {}."#, known_names("cut"))))?;
    let shape = match how {
        "parallel" => parallel,
        "perpendicular" => across,
        "slanted" if !slant.is_empty() => slant,
        _ => return Err(ways(s, !slant.is_empty())),
    };
    named(shape, es).ok_or_else(|| ways(s, !slant.is_empty()))
}
/// The ways a solid is cut, where a check asks for another.
fn ways(s: &str, slanted: bool) -> MathError {
    let mut list = vec![format!(r#"cut("{s}", "parallel")"#), format!(r#"cut("{s}", "perpendicular")"#)];
    if slanted {
        list.push(format!(r#"cut("{s}", "slanted")"#));
    }
    error(&format!(
        "cut takes a solid and how it is cut: {}. parallel is level with the base, and perpendicular is square to the \
         base through the middle.{}",
        list.join(", "),
        if slanted { "" } else { " The shape a slanted cut leaves on this solid depends on where it runs." }
    ))
}
/// The name of a flat shape a cut leaves, in English or Spanish.
fn named(shape: &str, es: bool) -> Option<Value> {
    let label = if es {
        match shape {
            "circle" => "círculo",
            "rectangle" => "rectángulo",
            "ellipse" => "elipse",
            "triangle" => "triángulo",
            "trapezoid" => "trapecio",
            "semicircle" => "semicírculo",
            "square" => "cuadrado",
            other => POLYGONS.iter().find(|p| p.0 == other)?.1,
        }
    } else {
        shape
    };
    Some(Value::Text(label.into()))
}
/// The shape the cut in a picture of a solid leaves. Level with the base, a pyramid or a prism leaves its base: the
/// polygon of its sides, a square or a rectangle of two lengths under a pyramid, the triangle or trapezoid a prism lies
/// on. Square to the base through the middle, a pyramid leaves a triangle and a prism a rectangle. A picture of any
/// other solid is read as the solid it names.
fn drawn_cut(figure: &BTreeMap<String, Value>, es: bool) -> Result<Value, MathError> {
    let how = text(figure.get("cut").ok_or_else(|| {
        error(r#"cut(figure) names the shape the cut in the picture leaves, and this picture has no cut. Give it one, such as cut = "parallel", or name the solid: cut("cone", "parallel")."#)
    })?)?;
    let solid = match (figure.get("box"), figure.get("solid")) {
        (Some(Value::List(_)), _) => "box",
        (_, Some(kind)) => text(kind)?,
        _ => return Err(error("cut(figure) reads the solid the picture draws, and this picture draws none.")),
    };
    let pyramid = solid == "pyramid";
    let sides = match figure.get("sides") {
        None => None,
        Some(n) => Some(
            n.as_rational()
                .filter(|n| n.is_integer())
                .and_then(|n| n.numer().to_usize())
                .filter(|n| (3..=12).contains(n))
                .ok_or_else(|| error("A polygon needs a whole number of sides from 3 to 12."))?,
        ),
    };
    let base = match (solid, figure.get("base"), sides) {
        ("prism", ..) if matches!(figure.get("triangle"), Some(Value::List(_))) => "triangle",
        ("prism", ..) if matches!(figure.get("trapezoid"), Some(Value::List(_))) => "trapezoid",
        ("pyramid", Some(Value::List(edges)), None | Some(4)) => match edges.as_slice() {
            [a, b] if a == b => "square",
            _ => "rectangle",
        },
        ("pyramid" | "prism", _, Some(4)) | ("pyramid", _, None) => "square",
        ("pyramid" | "prism", _, Some(n)) => POLYGONS[n - 3].0,
        _ => return section(solid, how, es),
    };
    let shape = match how {
        "parallel" => base,
        "perpendicular" if pyramid => "triangle",
        "perpendicular" => "rectangle",
        _ => return Err(ways(solid, false)),
    };
    named(shape, es).ok_or_else(|| ways(solid, false))
}
pub fn fact(name: &str, args: &[Value]) -> Result<Value, MathError> {
    if let (Some(Value::Record(figure)), "cut") = (args.first(), name) {
        return drawn_cut(figure, language(args.get(1))? == "es");
    }
    if name == "polygon" {
        let n = args[0]
            .as_rational()
            .filter(|n| n.is_integer())
            .and_then(|n| n.numer().to_usize())
            .filter(|n| (3..=12).contains(n))
            .ok_or_else(|| error("A polygon needs a whole number of sides from 3 to 12."))?;
        let (en, es) = POLYGONS[n - 3];
        return Ok(Value::Text(
            if language(args.get(1))? == "es" {
                es
            } else {
                en
            }
            .into(),
        ));
    }
    let s = text(&args[0])?
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase();
    let cut = if name == "cut" {
        let how = args.get(1).ok_or_else(|| error(r#"cut takes a solid and how it is cut: cut("cone", "parallel"), or a picture of a solid with a cut: cut(figure)."#))?;
        Some((text(how)?, language(args.get(2))? == "es"))
    } else {
        None
    };
    let known = |s: &str| match name {
        "coin" => coin(s).is_some(),
        "sides" => sides(s).is_some(),
        "solid" => solid(s).is_some(),
        _ => SECTIONS.iter().any(|(names, ..)| names.contains(&s)),
    };
    // The name as the table holds it: as written, or without the s or es of a plural.
    let one = [Some(s.as_str()), s.strip_suffix("es"), s.strip_suffix('s')]
        .into_iter()
        .flatten()
        .find(|s| known(s))
        .ok_or_else(|| error(&format!(r#"{name} does not know "{s}". It knows {}."#, known_names(name))))?;
    match (name, cut) {
        ("coin", _) => coin(one).map(number),
        ("sides", _) => sides(one).map(number),
        ("solid", _) => solid(one),
        (_, Some((how, es))) => return section(one, how, es),
        _ => None,
    }
    .ok_or_else(|| error(&format!(r#"{name} does not know "{s}". It knows {}."#, known_names(name))))
}

/// Infer the shortest repeated unit. If it is broken, identify a unique
/// outlier only when two or more other observations support its correction.
pub fn pattern(items: &[Value], field: &str, place: Option<&Value>) -> Result<Value, MathError> {
    if !(2..=512).contains(&items.len()) {
        return Err(error("Use a pattern of 2 to 512 items."));
    }
    let keys = items
        .iter()
        .map(|v| match v {
            Value::Text(s) if s == "?" || s.is_empty() => Ok(None),
            Value::Text(s) => Ok(Some(format!("s{}", s.trim().to_lowercase()))),
            Value::Rational(q) => Ok(Some(format!("n{q}"))),
            _ => Err(error("Use numbers, text or a question mark.")),
        })
        .collect::<Result<Vec<_>, _>>()?;
    for broken in [false, true] {
        'cycle: for p in 1..=items.len() / 2 {
            let mut unit = Vec::new();
            let mut odd = None;
            for offset in 0..p {
                let mut groups = std::collections::BTreeMap::new();
                for i in (offset..items.len()).step_by(p) {
                    if let Some(k) = &keys[i] {
                        groups.entry(k).or_insert_with(Vec::new).push(i);
                    }
                }
                match groups.len() {
                    1 => unit.push(items[groups.values().next().unwrap()[0]].clone()),
                    2 if broken && odd.is_none() => {
                        let Some(lone) = groups.values().find(|v| v.len() == 1) else {
                            continue 'cycle;
                        };
                        let Some(others) = groups.values().find(|v| v.len() >= 2) else {
                            continue 'cycle;
                        };
                        odd = Some((lone[0], others[0]));
                    }
                    _ => continue 'cycle,
                }
            }
            if let Some((i, j)) = odd {
                return match field {
                    "mistake" => Ok(number(i as i64 + 1)),
                    "belongs" => Ok(items[j].clone()),
                    _ => Err(error("Pattern contains a mistake.")),
                };
            }
            return Ok(match field {
                "next" => unit[items.len() % p].clone(),
                "unit" => Value::List(unit),
                "period" => number(p as i64),
                "at" => {
                    let n = place
                        .and_then(Value::as_rational)
                        .filter(|q| q.is_integer())
                        .and_then(|q| q.numer().to_u64())
                        .filter(|n| *n > 0)
                        .ok_or_else(|| error("Positions start at one."))?;
                    unit[((n - 1) % p as u64) as usize].clone()
                }
                "missing" => {
                    let mut gaps: Vec<_> = keys
                        .iter()
                        .enumerate()
                        .filter(|(_, v)| v.is_none())
                        .map(|(i, _)| unit[i % p].clone())
                        .collect();
                    match gaps.len() {
                        0 => return Err(error("No missing items.")),
                        1 => gaps.remove(0),
                        _ => Value::List(gaps),
                    }
                }
                _ => return Err(error("Unknown pattern field.")),
            });
        }
    }
    Err(error("No supported repeating pattern."))
}
