//! Bilingual classroom vocabulary for the discrete facts used by a check.
use super::classroom::{error, language, number, text};
use math_engine_core::{MathError, Value};
use num_traits::ToPrimitive;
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
pub(crate) fn sides(s: &str) -> Option<i64> {
    Some(match s {
        "square" | "rectangle" | "rhombus" | "parallelogram" | "trapezoid" | "kite"
        | "cuadrado" | "rectángulo" | "rombo" | "paralelogramo" | "trapecio" | "cometa" => 4,
        "octógono" => 8,
        "nonágono" => 9,
        "circle" | "oval" | "ellipse" | "círculo" | "óvalo" | "elipse" => 0,
        _ => 3 + POLYGONS.iter().position(|(en, es)| s == *en || s == *es)? as i64,
    })
}
fn coin(s: &str) -> Option<i64> {
    Some(match s {
        "penny" | "pennies" | "1c" | "1p" => 1,
        "2c" | "2p" => 2,
        "nickel" | "5c" | "5p" => 5,
        "dime" | "10c" | "10p" => 10,
        "20c" | "20p" => 20,
        "quarter" => 25,
        "half dollar" | "50c" | "50p" => 50,
        "dollar" | "dollar coin" | "€1" | "£1" => 100,
        "€2" | "£2" => 200,
        _ => return None,
    })
}
fn solid(s: &str) -> Option<Value> {
    let (flat, edges, corners) = match s {
        "cylinder" | "cilindro" => (2, 0, 0),
        "cone" | "cono" => (1, 0, 0),
        "sphere" | "esfera" | "ball" => (0, 0, 0),
        "cube" | "cubo" | "rectangular prism" | "cuboid" | "box" | "prisma rectangular"
        | "caja" => (6, 12, 8),
        "tetrahedron" | "tetraedro" => (4, 6, 4),
        "octahedron" | "octaedro" => (8, 12, 6),
        "dodecahedron" | "dodecaedro" => (12, 30, 20),
        "icosahedron" | "icosaedro" => (20, 30, 12),
        _ => {
            let prism = s
                .strip_suffix(" prism")
                .or_else(|| s.strip_prefix("prisma "));
            let base = prism
                .or_else(|| s.strip_suffix(" pyramid"))
                .or_else(|| s.strip_prefix("pirámide "))?;
            let n = match base {
                "triangular" => 3,
                "square" | "cuadrada" | "cuadrangular" => 4,
                "pentagonal" => 5,
                "hexagonal" => 6,
                "octagonal" => 8,
                _ => return None,
            };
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
    // Textbooks disagree on the edges of curved solids. Only expose unambiguous counts.
    if edges > 0 {
        info.extend([
            ("faces".into(), number(flat)),
            ("edges".into(), number(edges)),
            ("vertices".into(), number(corners)),
        ]);
    }
    Some(Value::Record(info))
}
fn section(s: &str, how: &str, es: bool) -> Option<Value> {
    let (parallel, across, slant) = match s {
        "cylinder" => ("circle", "rectangle", "ellipse"),
        "cone" => ("circle", "triangle", "ellipse"),
        "frustum" => ("circle", "trapezoid", "ellipse"),
        "sphere" => ("circle", "circle", "circle"),
        "hemisphere" => ("circle", "semicircle", ""),
        "cube" => ("square", "square", ""),
        "rectangular prism" | "box" | "cuboid" => ("rectangle", "rectangle", ""),
        "prism" | "triangular prism" => ("triangle", "rectangle", ""),
        "pentagonal prism" => ("pentagon", "rectangle", ""),
        "hexagonal prism" => ("hexagon", "rectangle", ""),
        "octagonal prism" => ("octagon", "rectangle", ""),
        "trapezoidal prism" => ("trapezoid", "rectangle", ""),
        "triangular pyramid" => ("triangle", "triangle", ""),
        "square pyramid" | "pyramid" => ("square", "triangle", ""),
        "rectangular pyramid" => ("rectangle", "triangle", ""),
        "pentagonal pyramid" => ("pentagon", "triangle", ""),
        "hexagonal pyramid" => ("hexagon", "triangle", ""),
        "octagonal pyramid" => ("octagon", "triangle", ""),
        _ => return None,
    };
    let shape = match how {
        "parallel" => parallel,
        "perpendicular" => across,
        "slanted" if !slant.is_empty() => slant,
        _ => return None,
    };
    named(shape, es)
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
    let unknown = || error(&format!("No unambiguous cut result for {solid}."));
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
        _ => return section(solid, how, es).ok_or_else(unknown),
    };
    let shape = match how {
        "parallel" => base,
        "perpendicular" if pyramid => "triangle",
        "perpendicular" => "rectangle",
        _ => return Err(unknown()),
    };
    named(shape, es).ok_or_else(unknown)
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
    let lookup = |s: &str| match name {
        "coin" => coin(s).map(number),
        "sides" => sides(s).map(number),
        "solid" => solid(s),
        _ => cut.and_then(|(how, es)| section(s, how, es)),
    };
    lookup(&s)
        .or_else(|| s.strip_suffix("es").and_then(lookup))
        .or_else(|| s.strip_suffix('s').and_then(lookup))
        .ok_or_else(|| error(&format!("No unambiguous {name} result for {s}.")))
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
