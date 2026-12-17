use std::cmp::Ordering;
use std::collections::{BTreeMap, VecDeque};

use math_engine_core::{MathError, Rational, Value};
use num_traits::ToPrimitive;

type Pt = (Rational, Rational);

const MAX_LAYOUT_DIM: usize = 200;
const MAX_LAYOUT_CELLS: usize = 10_000;
const MAX_BUILDING_HEIGHT: i64 = 1000;
const MIN_SITES: usize = 2;
const MAX_SITES: usize = 12;
const MAX_SITE_LEN: usize = 1024;
const MAX_IMAGE_POINTS: usize = 4096;
const MAX_IMAGE_MOVES: usize = 256;
const MAX_MOVE_STR_LEN: usize = 512;
const MAX_NUM_STR_LEN: usize = 256;
const MAX_INPUT_BITS: u64 = 512;
const MAX_WORK_BITS: u64 = 8192;

const BUILDING_HOW: &str = "building takes the layout of a solid of unit cubes: its rows from the back to the front, each a list of how many cubes stand at each spot from left to right, as building([[2, 1, 1], [1, 0, 0]]).";
const FOLDS_HOW: &str = "folds takes a net of squares: its rows from the top, each a list with 1 where a square is and 0 where none is, as folds([[0, 1, 0], [1, 1, 1], [0, 1, 0], [0, 1, 0]]).";
const NEAREST_HOW: &str = "nearest takes two to twelve sites and a place, as nearest([[2, 2, \"A\"], [8, 2, \"B\"]], [7, 4]), and gives the site nearest the place.";
const VORONOI_HOW: &str = "voronoi takes two to twelve sites, as voronoi([[2, 2], [8, 2], [5, 8]]), and gives the corners of their cells as .vertices, from left to right.";
const IMAGE_POINTS_HOW: &str = "image takes a point, [1, 2], or a list of points, [[1, 2], [4, 2]], and then the moves in turn.";
const IMAGE_MOVES_HOW: &str =
    "image takes the points and then at least one move, as image([1, 2], \"translate 3, -2\").";
const ROTATE_EXACT_ERR: &str = "image rotates by 90, 180 or 270 degrees, which keep points exact.";

const ROLLS: [(isize, isize, [usize; 6]); 4] = [
    (-1, 0, [2, 3, 1, 0, 4, 5]),
    (1, 0, [3, 2, 0, 1, 4, 5]),
    (0, -1, [4, 5, 2, 3, 1, 0]),
    (0, 1, [5, 4, 2, 3, 0, 1]),
];

pub fn spatial(name: &str, args: &[Value]) -> Result<Value, MathError> {
    match name {
        "building" => building(args),
        "folds" => folds(args),
        "nearest" => nearest(args),
        "voronoi" => voronoi(args),
        "image" => image(args),
        _ => Err(MathError::DomainError(format!(
            "unknown spatial function \"{}\".",
            name
        ))),
    }
}

fn check_bits(r: &Rational, limit: u64, context: &str) -> Result<(), MathError> {
    if r.bits() > limit {
        Err(MathError::DomainError(format!(
            "{}: number exceeds precision limit.",
            context
        )))
    } else {
        Ok(())
    }
}

fn add_checked(a: Rational, b: Rational, context: &str) -> Result<Rational, MathError> {
    let r = a + b;
    check_bits(&r, MAX_WORK_BITS, context)?;
    Ok(r)
}

fn sub_checked(a: Rational, b: Rational, context: &str) -> Result<Rational, MathError> {
    let r = a - b;
    check_bits(&r, MAX_WORK_BITS, context)?;
    Ok(r)
}

fn mul_checked(a: Rational, b: Rational, context: &str) -> Result<Rational, MathError> {
    let r = a * b;
    check_bits(&r, MAX_WORK_BITS, context)?;
    Ok(r)
}

fn div_checked(a: Rational, b: &Rational, context: &str) -> Result<Rational, MathError> {
    let r = a.checked_div(b)?;
    check_bits(&r, MAX_WORK_BITS, context)?;
    Ok(r)
}

fn parse_unsigned_int_rational(digits: &str, context: &str) -> Result<Rational, MathError> {
    let stripped = digits.trim_start_matches('0');
    let canon = if stripped.is_empty() { "0" } else { stripped };
    let r = Rational::parse(canon)?;
    check_bits(&r, MAX_INPUT_BITS, context)?;
    Ok(r)
}

fn parse_rational_str(raw: &str, context: &str) -> Result<Rational, MathError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(MathError::DomainError(format!(
            "{}: expected a number, got empty text.",
            context
        )));
    }
    if trimmed.len() > MAX_NUM_STR_LEN {
        return Err(MathError::DomainError(format!(
            "{}: number is too long.",
            context
        )));
    }
    let (neg, body) = if let Some(rest) = trimmed.strip_prefix('-') {
        (true, rest)
    } else if let Some(rest) = trimmed.strip_prefix('\u{2212}') {
        (true, rest)
    } else {
        (false, trimmed)
    };
    if body.is_empty() {
        return Err(MathError::DomainError(format!(
            "{}: invalid number \"{}\".",
            context, raw
        )));
    }
    let value = if let Some((num_s, den_s)) = body.split_once('/') {
        if num_s.is_empty()
            || den_s.is_empty()
            || !num_s.bytes().all(|b| b.is_ascii_digit())
            || !den_s.bytes().all(|b| b.is_ascii_digit())
        {
            return Err(MathError::DomainError(format!(
                "{}: invalid fraction \"{}\".",
                context, raw
            )));
        }
        let n = parse_unsigned_int_rational(num_s, context)?;
        let d = parse_unsigned_int_rational(den_s, context)?;
        if d.is_zero() {
            return Err(MathError::DomainError(format!(
                "{}: division by zero in \"{}\".",
                context, raw
            )));
        }
        n.checked_div(&d)?
    } else if let Some((int_s, frac_s)) = body.split_once('.') {
        if (int_s.is_empty() && frac_s.is_empty())
            || !int_s.bytes().all(|b| b.is_ascii_digit())
            || !frac_s.bytes().all(|b| b.is_ascii_digit())
        {
            return Err(MathError::DomainError(format!(
                "{}: invalid decimal \"{}\".",
                context, raw
            )));
        }
        let mut combined = String::with_capacity(int_s.len() + frac_s.len());
        combined.push_str(int_s);
        combined.push_str(frac_s);
        let n = parse_unsigned_int_rational(&combined, context)?;
        if frac_s.is_empty() || n.is_zero() {
            n
        } else {
            let mut pow10 = String::with_capacity(1 + frac_s.len());
            pow10.push('1');
            for _ in 0..frac_s.len() {
                pow10.push('0');
            }
            let d = Rational::parse(&pow10)?;
            n.checked_div(&d)?
        }
    } else {
        if !body.bytes().all(|b| b.is_ascii_digit()) {
            return Err(MathError::DomainError(format!(
                "{}: invalid number \"{}\".",
                context, raw
            )));
        }
        parse_unsigned_int_rational(body, context)?
    };
    let signed = if neg && !value.is_zero() {
        -value
    } else {
        value
    };
    check_bits(&signed, MAX_INPUT_BITS, context)?;
    Ok(signed)
}

fn fraction_of(val: &Value, context: &str) -> Result<Rational, MathError> {
    match val {
        Value::Rational(r) => {
            check_bits(r, MAX_INPUT_BITS, context)?;
            Ok(r.clone())
        }
        Value::Text(s) => parse_rational_str(s, context),
        _ => Err(MathError::DomainError(format!(
            "{}: expected a number.",
            context
        ))),
    }
}

fn layout_of(val: &Value, max_val: i64, how: &str) -> Result<Vec<Vec<i64>>, MathError> {
    let rows_val = match val {
        Value::List(rows) => rows,
        _ => return Err(MathError::DomainError(how.to_string())),
    };
    if rows_val.is_empty() {
        return Err(MathError::DomainError(how.to_string()));
    }
    if rows_val.len() > MAX_LAYOUT_DIM {
        return Err(MathError::DomainError(format!(
            "layout has too many rows (max {}).",
            MAX_LAYOUT_DIM
        )));
    }
    let mut cols: Option<usize> = None;
    let mut grid = Vec::with_capacity(rows_val.len());
    for row_val in rows_val {
        let cells = match row_val {
            Value::List(cells) => cells,
            _ => return Err(MathError::DomainError(how.to_string())),
        };
        if cells.is_empty() {
            return Err(MathError::DomainError(how.to_string()));
        }
        match cols {
            None => {
                if cells.len() > MAX_LAYOUT_DIM {
                    return Err(MathError::DomainError(format!(
                        "layout has too many columns (max {}).",
                        MAX_LAYOUT_DIM
                    )));
                }
                if rows_val.len().saturating_mul(cells.len()) > MAX_LAYOUT_CELLS {
                    return Err(MathError::DomainError(format!(
                        "layout has too many cells (max {}).",
                        MAX_LAYOUT_CELLS
                    )));
                }
                cols = Some(cells.len());
            }
            Some(expected) if cells.len() != expected => {
                return Err(MathError::DomainError(how.to_string()));
            }
            Some(_) => {}
        }
        let mut row = Vec::with_capacity(cells.len());
        for cell in cells {
            let r = match cell {
                Value::Rational(r) => r,
                _ => return Err(MathError::DomainError(how.to_string())),
            };
            if !r.is_integer() || r.is_negative() {
                return Err(MathError::DomainError(how.to_string()));
            }
            let n = match r.numer().to_i64() {
                Some(n) if (0..=max_val).contains(&n) => n,
                _ => return Err(MathError::DomainError(how.to_string())),
            };
            row.push(n);
        }
        grid.push(row);
    }
    Ok(grid)
}

fn building(args: &[Value]) -> Result<Value, MathError> {
    if args.len() != 1 {
        return Err(MathError::DomainError(BUILDING_HOW.to_string()));
    }
    let grid = layout_of(&args[0], MAX_BUILDING_HEIGHT, BUILDING_HOW)?;
    let rows = grid.len();
    let cols = grid[0].len();

    let mut cubes: i64 = 0;
    let mut surface: i64 = 0;
    let mut top_values = Vec::with_capacity(rows);
    let mut seen_top: i64 = 0;

    for r in 0..rows {
        let mut top_row = Vec::with_capacity(cols);
        for c in 0..cols {
            let n = grid[r][c];
            let has_cube = if n > 0 { 1 } else { 0 };
            top_row.push(Value::Rational(Rational::from_i64(has_cube)));
            seen_top += has_cube;
            cubes += n;

            let up = if r > 0 { grid[r - 1][c] } else { 0 };
            let down = if r + 1 < rows { grid[r + 1][c] } else { 0 };
            let left = if c > 0 { grid[r][c - 1] } else { 0 };
            let right = if c + 1 < cols { grid[r][c + 1] } else { 0 };

            let caps = if n > 0 { 2 } else { 0 };
            surface +=
                caps + (n - up).max(0) + (n - down).max(0) + (n - left).max(0) + (n - right).max(0);
        }
        top_values.push(Value::List(top_row));
    }

    let mut front_nums = Vec::with_capacity(cols);
    let mut seen_front: i64 = 0;
    for c in 0..cols {
        let mut max_h: i64 = 0;
        for row in &grid {
            if row[c] > max_h {
                max_h = row[c];
            }
        }
        seen_front += max_h;
        front_nums.push(Value::Rational(Rational::from_i64(max_h)));
    }

    let mut side_nums = Vec::with_capacity(rows);
    let mut seen_side: i64 = 0;
    for r in (0..rows).rev() {
        let mut max_h: i64 = 0;
        for &n in &grid[r] {
            if n > max_h {
                max_h = n;
            }
        }
        seen_side += max_h;
        side_nums.push(Value::Rational(Rational::from_i64(max_h)));
    }

    let mut seen_map = BTreeMap::new();
    seen_map.insert(
        "front".to_string(),
        Value::Rational(Rational::from_i64(seen_front)),
    );
    seen_map.insert(
        "side".to_string(),
        Value::Rational(Rational::from_i64(seen_side)),
    );
    seen_map.insert(
        "top".to_string(),
        Value::Rational(Rational::from_i64(seen_top)),
    );

    let mut record = BTreeMap::new();
    record.insert(
        "cubes".to_string(),
        Value::Rational(Rational::from_i64(cubes)),
    );
    record.insert(
        "surface".to_string(),
        Value::Rational(Rational::from_i64(surface)),
    );
    record.insert("front".to_string(), Value::List(front_nums));
    record.insert("side".to_string(), Value::List(side_nums));
    record.insert("top".to_string(), Value::List(top_values));
    record.insert("seen".to_string(), Value::Record(seen_map));

    Ok(Value::Record(record))
}

fn folds(args: &[Value]) -> Result<Value, MathError> {
    if args.len() != 1 {
        return Err(MathError::DomainError(FOLDS_HOW.to_string()));
    }
    let grid = layout_of(&args[0], 1, FOLDS_HOW)?;
    let rows = grid.len();
    let cols = grid[0].len();

    let mut squares: usize = 0;
    let mut first: Option<(usize, usize)> = None;
    for r in 0..rows {
        for c in 0..cols {
            if grid[r][c] != 0 {
                squares += 1;
                if first.is_none() {
                    first = Some((r, c));
                }
            }
        }
    }
    if squares != 6 {
        return Ok(Value::Bool(false));
    }
    let start = match first {
        Some(pos) => pos,
        None => return Ok(Value::Bool(false)),
    };

    let mut seen = vec![vec![false; cols]; rows];
    let mut faces = [false; 6];
    let mut reached: usize = 0;
    let mut queue: VecDeque<((usize, usize), [usize; 6])> = VecDeque::new();

    seen[start.0][start.1] = true;
    queue.push_back((start, [0, 1, 2, 3, 4, 5]));

    while let Some(((r, c), cube)) = queue.pop_front() {
        reached += 1;
        faces[cube[0]] = true;
        for &(dr, dc, perm) in &ROLLS {
            let nr = r as isize + dr;
            let nc = c as isize + dc;
            if nr < 0 || nc < 0 {
                continue;
            }
            let nr = nr as usize;
            let nc = nc as usize;
            if nr >= rows || nc >= cols || grid[nr][nc] == 0 || seen[nr][nc] {
                continue;
            }
            seen[nr][nc] = true;
            let next_cube = [
                cube[perm[0]],
                cube[perm[1]],
                cube[perm[2]],
                cube[perm[3]],
                cube[perm[4]],
                cube[perm[5]],
            ];
            queue.push_back(((nr, nc), next_cube));
        }
    }

    Ok(Value::Bool(reached == 6 && faces.iter().all(|&f| f)))
}

fn sites_of<'a>(
    sites: &'a Value,
    what: &str,
    how: &str,
) -> Result<(&'a [Value], Vec<Pt>), MathError> {
    let list = match sites {
        Value::List(items) if (MIN_SITES..=MAX_SITES).contains(&items.len()) => items,
        _ => return Err(MathError::DomainError(how.to_string())),
    };
    let mut points = Vec::with_capacity(list.len());
    for site in list {
        let items = match site {
            Value::List(items) if items.len() >= 2 => {
                if items.len() > MAX_SITE_LEN {
                    return Err(MathError::DomainError(format!(
                        "{}: site has too many entries (max {}).",
                        what, MAX_SITE_LEN
                    )));
                }
                items
            }
            _ => return Err(MathError::DomainError(how.to_string())),
        };
        let x = fraction_of(&items[0], what)?;
        let y = fraction_of(&items[1], what)?;
        points.push((x, y));
    }
    Ok((list.as_slice(), points))
}

fn far_apart(p: &Pt, q: &Pt, context: &str) -> Result<Rational, MathError> {
    let dx = sub_checked(p.0.clone(), q.0.clone(), context)?;
    let dy = sub_checked(p.1.clone(), q.1.clone(), context)?;
    let dx2 = mul_checked(dx.clone(), dx, context)?;
    let dy2 = mul_checked(dy.clone(), dy, context)?;
    add_checked(dx2, dy2, context)
}

fn nearest(args: &[Value]) -> Result<Value, MathError> {
    if args.len() != 2 {
        return Err(MathError::DomainError(NEAREST_HOW.to_string()));
    }
    let (raw_sites, points) = sites_of(&args[0], "nearest", NEAREST_HOW)?;
    let place_items = match &args[1] {
        Value::List(items) if items.len() >= 2 => {
            if items.len() > MAX_SITE_LEN {
                return Err(MathError::DomainError(format!(
                    "nearest: place has too many entries (max {}).",
                    MAX_SITE_LEN
                )));
            }
            items
        }
        _ => return Err(MathError::DomainError(NEAREST_HOW.to_string())),
    };
    let from = (
        fraction_of(&place_items[0], "nearest")?,
        fraction_of(&place_items[1], "nearest")?,
    );

    let mut best: usize = 0;
    let mut best_dist = far_apart(&points[0], &from, "nearest")?;
    let mut tied = false;

    for (i, point) in points.iter().enumerate().skip(1) {
        let dist = far_apart(point, &from, "nearest")?;
        match dist.cmp(&best_dist) {
            Ordering::Less => {
                best = i;
                best_dist = dist;
                tied = false;
            }
            Ordering::Equal => {
                tied = true;
            }
            Ordering::Greater => {}
        }
    }

    if tied {
        return Err(MathError::DomainError(format!(
            "nearest: two sites are equally near ({}, {}), which is on the edge between their cells.",
            from.0, from.1
        )));
    }
    Ok(raw_sites[best].clone())
}

fn voronoi(args: &[Value]) -> Result<Value, MathError> {
    if args.len() != 1 {
        return Err(MathError::DomainError(VORONOI_HOW.to_string()));
    }
    let (_, points) = sites_of(&args[0], "voronoi", VORONOI_HOW)?;
    let n = points.len();
    let two = Rational::from_i64(2);

    let mut squares = Vec::with_capacity(n);
    for p in &points {
        let x2 = mul_checked(p.0.clone(), p.0.clone(), "voronoi")?;
        let y2 = mul_checked(p.1.clone(), p.1.clone(), "voronoi")?;
        squares.push(add_checked(x2, y2, "voronoi")?);
    }

    let mut found: Vec<Pt> = Vec::new();
    for i in 0..n {
        for j in (i + 1)..n {
            for k in (j + 1)..n {
                let a = &points[i];
                let b = &points[j];
                let c = &points[k];

                let by_cy = sub_checked(b.1.clone(), c.1.clone(), "voronoi")?;
                let cy_ay = sub_checked(c.1.clone(), a.1.clone(), "voronoi")?;
                let ay_by = sub_checked(a.1.clone(), b.1.clone(), "voronoi")?;

                let det_a = mul_checked(a.0.clone(), by_cy.clone(), "voronoi")?;
                let det_b = mul_checked(b.0.clone(), cy_ay.clone(), "voronoi")?;
                let det_c = mul_checked(c.0.clone(), ay_by.clone(), "voronoi")?;
                let det_ab = add_checked(det_a, det_b, "voronoi")?;
                let det = add_checked(det_ab, det_c, "voronoi")?;
                let twice = mul_checked(two.clone(), det, "voronoi")?;
                if twice.is_zero() {
                    continue;
                }

                let x_a = mul_checked(squares[i].clone(), by_cy, "voronoi")?;
                let x_b = mul_checked(squares[j].clone(), cy_ay, "voronoi")?;
                let x_c = mul_checked(squares[k].clone(), ay_by, "voronoi")?;
                let x_ab = add_checked(x_a, x_b, "voronoi")?;
                let x_num = add_checked(x_ab, x_c, "voronoi")?;
                let x = div_checked(x_num, &twice, "voronoi")?;

                let cx_bx = sub_checked(c.0.clone(), b.0.clone(), "voronoi")?;
                let ax_cx = sub_checked(a.0.clone(), c.0.clone(), "voronoi")?;
                let bx_ax = sub_checked(b.0.clone(), a.0.clone(), "voronoi")?;
                let y_a = mul_checked(squares[i].clone(), cx_bx, "voronoi")?;
                let y_b = mul_checked(squares[j].clone(), ax_cx, "voronoi")?;
                let y_c = mul_checked(squares[k].clone(), bx_ax, "voronoi")?;
                let y_ab = add_checked(y_a, y_b, "voronoi")?;
                let y_num = add_checked(y_ab, y_c, "voronoi")?;
                let y = div_checked(y_num, &twice, "voronoi")?;

                let corner = (x, y);
                let far = far_apart(&corner, a, "voronoi")?;

                let mut closer = false;
                for p in &points {
                    if far_apart(&corner, p, "voronoi")? < far {
                        closer = true;
                        break;
                    }
                }
                if closer {
                    continue;
                }
                if !found
                    .iter()
                    .any(|one| one.0 == corner.0 && one.1 == corner.1)
                {
                    found.push(corner);
                }
            }
        }
    }

    found.sort_by(|a, b| a.0.cmp(&b.0).then_with(|| a.1.cmp(&b.1)));

    let vertices: Vec<Value> = found
        .into_iter()
        .map(|(x, y)| Value::List(vec![Value::Rational(x), Value::Rational(y)]))
        .collect();

    let mut record = BTreeMap::new();
    record.insert("vertices".to_string(), Value::List(vertices));
    Ok(Value::Record(record))
}

fn is_point_container(v: &Value) -> bool {
    matches!(v, Value::List(_) | Value::Tuple(_) | Value::Point(_))
}

fn extract_point(v: &Value) -> Result<Pt, MathError> {
    match v {
        Value::Point(pt) => {
            check_bits(&pt.x, MAX_INPUT_BITS, "image")?;
            check_bits(&pt.y, MAX_INPUT_BITS, "image")?;
            Ok((pt.x.clone(), pt.y.clone()))
        }
        Value::Tuple(items) | Value::List(items) if items.len() == 2 => {
            let x = fraction_of(&items[0], "image")?;
            let y = fraction_of(&items[1], "image")?;
            Ok((x, y))
        }
        _ => Err(MathError::DomainError(IMAGE_POINTS_HOW.to_string())),
    }
}

fn moved_points(given: &Value) -> Result<(bool, Vec<Pt>), MathError> {
    let one = match given {
        Value::Point(_) | Value::Tuple(_) => true,
        Value::List(items) if items.len() == 2 && !is_point_container(&items[0]) => true,
        _ => false,
    };
    if one {
        return Ok((true, vec![extract_point(given)?]));
    }
    let list = match given {
        Value::List(items) if !items.is_empty() => items,
        _ => return Err(MathError::DomainError(IMAGE_POINTS_HOW.to_string())),
    };
    if list.len() > MAX_IMAGE_POINTS {
        return Err(MathError::DomainError(format!(
            "image supports at most {} points at once.",
            MAX_IMAGE_POINTS
        )));
    }
    let mut points = Vec::with_capacity(list.len());
    for item in list {
        points.push(extract_point(item)?);
    }
    Ok((false, points))
}

enum PlaneMove {
    Translate(Rational, Rational),
    ReflectXAxis,
    ReflectYAxis,
    ReflectYX,
    ReflectYNegX,
    ReflectVertical(Rational),
    ReflectHorizontal(Rational),
    Rotate { quarter_turns: u8, center: Pt },
    Dilate { factor: Rational, center: Pt },
}

fn strip_keyword<'a>(s: &'a str, kw: &str) -> Option<&'a str> {
    let rest = s.strip_prefix(kw)?;
    match rest.chars().next() {
        None => Some(rest),
        Some(c) if !c.is_alphabetic() => Some(rest),
        Some(_) => None,
    }
}

fn split_num_prefix(s: &str) -> Option<(&str, &str)> {
    let mut chars = s.char_indices().peekable();
    if let Some(&(_, '-')) = chars.peek() {
        chars.next();
    }
    while let Some(&(_, c)) = chars.peek() {
        if c.is_whitespace() {
            chars.next();
        } else {
            break;
        }
    }
    let mut count: usize = 0;
    let mut end = s.len();
    while let Some(&(idx, c)) = chars.peek() {
        if c.is_ascii_digit() || c == '.' || c == '/' {
            count += 1;
            chars.next();
        } else {
            end = idx;
            break;
        }
    }
    if count == 0 {
        None
    } else {
        Some((&s[..end], &s[end..]))
    }
}

fn parse_move_number(text: &str) -> Result<Rational, MathError> {
    let clean: String = text.chars().filter(|c| !c.is_whitespace()).collect();
    parse_rational_str(&clean, "image")
}

fn parse_optional_about(s: &str) -> Result<Option<Pt>, MathError> {
    let s = s.trim();
    if s.is_empty() {
        return Ok(Some((Rational::zero(), Rational::zero())));
    }
    let rest = match strip_keyword(s, "about") {
        Some(r) => r.trim_start(),
        None => return Ok(None),
    };
    if rest == "origin" {
        return Ok(Some((Rational::zero(), Rational::zero())));
    }
    if let Some(after_the) = strip_keyword(rest, "the") {
        if after_the.trim() == "origin" {
            return Ok(Some((Rational::zero(), Rational::zero())));
        }
    }
    let (has_paren, rest) = match rest.strip_prefix('(') {
        Some(r) => (true, r.trim_start()),
        None => (false, rest),
    };
    let (x_str, rest) = match split_num_prefix(rest) {
        Some(pair) => pair,
        None => return Ok(None),
    };
    let rest = match rest.trim_start().strip_prefix(',') {
        Some(r) => r.trim_start(),
        None => return Ok(None),
    };
    let (y_str, rest) = match split_num_prefix(rest) {
        Some(pair) => pair,
        None => return Ok(None),
    };
    let rest = rest.trim_start();
    let rest = if has_paren {
        match rest.strip_prefix(')') {
            Some(r) => r.trim(),
            None => return Ok(None),
        }
    } else {
        rest.trim()
    };
    if !rest.is_empty() {
        return Ok(None);
    }
    let x = parse_move_number(x_str)?;
    let y = parse_move_number(y_str)?;
    Ok(Some((x, y)))
}

fn parse_translate(text: &str) -> Result<Option<PlaneMove>, MathError> {
    let rest = match strip_keyword(text, "translate") {
        Some(r) => r.trim_start(),
        None => return Ok(None),
    };
    let (closing, rest) = if let Some(r) = rest.strip_prefix('(') {
        (Some(')'), r.trim_start())
    } else if let Some(r) = rest.strip_prefix('<') {
        (Some('>'), r.trim_start())
    } else {
        (None, rest)
    };
    let (a_str, rest) = match split_num_prefix(rest) {
        Some(pair) => pair,
        None => return Ok(None),
    };
    let rest = match rest.trim_start().strip_prefix(',') {
        Some(r) => r.trim_start(),
        None => return Ok(None),
    };
    let (b_str, rest) = match split_num_prefix(rest) {
        Some(pair) => pair,
        None => return Ok(None),
    };
    let rest = rest.trim_start();
    let rest = match closing {
        Some(ch) => match rest.strip_prefix(ch) {
            Some(r) => r.trim(),
            None => return Ok(None),
        },
        None => rest.trim(),
    };
    if !rest.is_empty() {
        return Ok(None);
    }
    let a = parse_move_number(a_str)?;
    let b = parse_move_number(b_str)?;
    Ok(Some(PlaneMove::Translate(a, b)))
}

fn parse_reflect(text: &str) -> Result<Option<PlaneMove>, MathError> {
    let mut rest = match strip_keyword(text, "reflect") {
        Some(r) => r.trim_start(),
        None => return Ok(None),
    };
    if let Some(r) = strip_keyword(rest, "over")
        .or_else(|| strip_keyword(rest, "across"))
        .or_else(|| strip_keyword(rest, "in"))
    {
        rest = r.trim_start();
    }
    if let Some(r) = strip_keyword(rest, "the") {
        rest = r.trim_start();
    }
    let line: String = rest.chars().filter(|c| !c.is_whitespace()).collect();
    match line.as_str() {
        "x-axis" | "xaxis" | "y=0" => Ok(Some(PlaneMove::ReflectXAxis)),
        "y-axis" | "yaxis" | "x=0" => Ok(Some(PlaneMove::ReflectYAxis)),
        "y=x" => Ok(Some(PlaneMove::ReflectYX)),
        "y=-x" => Ok(Some(PlaneMove::ReflectYNegX)),
        _ => {
            if let Some(num) = line.strip_prefix("x=") {
                if !num.is_empty()
                    && num
                        .chars()
                        .all(|c| c == '-' || c.is_ascii_digit() || c == '.' || c == '/')
                {
                    let c = parse_move_number(num)?;
                    return Ok(Some(PlaneMove::ReflectVertical(c)));
                }
            }
            if let Some(num) = line.strip_prefix("y=") {
                if !num.is_empty()
                    && num
                        .chars()
                        .all(|c| c == '-' || c.is_ascii_digit() || c == '.' || c == '/')
                {
                    let e = parse_move_number(num)?;
                    return Ok(Some(PlaneMove::ReflectHorizontal(e)));
                }
            }
            Ok(None)
        }
    }
}

fn parse_rotate(text: &str) -> Result<Option<PlaneMove>, MathError> {
    let rest = match strip_keyword(text, "rotate") {
        Some(r) => r.trim_start(),
        None => return Ok(None),
    };
    let mut chars = rest.char_indices().peekable();
    if let Some(&(_, '-')) = chars.peek() {
        chars.next();
    }
    let mut digit_count: usize = 0;
    let mut end = rest.len();
    while let Some(&(idx, c)) = chars.peek() {
        if c.is_ascii_digit() {
            digit_count += 1;
            chars.next();
        } else {
            end = idx;
            break;
        }
    }
    if digit_count == 0 {
        return Ok(None);
    }
    let angle_str = &rest[..end];
    let after_angle = &rest[end..];
    if after_angle.starts_with('.') || after_angle.starts_with('/') {
        return Err(MathError::DomainError(ROTATE_EXACT_ERR.to_string()));
    }
    let angle = angle_str
        .parse::<i64>()
        .map_err(|_| MathError::DomainError("image rotation angle is too large.".to_string()))?;

    let mut rest = after_angle.trim_start();
    if let Some(r) = rest.strip_prefix('\u{00b0}') {
        rest = r.trim_start();
    }
    if let Some(r) = strip_keyword(rest, "degrees").or_else(|| strip_keyword(rest, "degree")) {
        rest = r.trim_start();
    }
    let clockwise = if let Some(r) = strip_keyword(rest, "clockwise") {
        rest = r.trim_start();
        true
    } else if let Some(r) =
        strip_keyword(rest, "counterclockwise").or_else(|| strip_keyword(rest, "anticlockwise"))
    {
        rest = r.trim_start();
        false
    } else {
        false
    };

    let center = match parse_optional_about(rest)? {
        Some(c) => c,
        None => return Ok(None),
    };

    let a = angle.rem_euclid(360);
    let turn = if clockwise { (360 - a) % 360 } else { a };
    if turn % 90 != 0 {
        return Err(MathError::DomainError(ROTATE_EXACT_ERR.to_string()));
    }
    Ok(Some(PlaneMove::Rotate {
        quarter_turns: (turn / 90) as u8,
        center,
    }))
}

fn parse_dilate(text: &str) -> Result<Option<PlaneMove>, MathError> {
    let mut rest = match strip_keyword(text, "dilate") {
        Some(r) => r.trim_start(),
        None => return Ok(None),
    };
    if let Some(r) = strip_keyword(rest, "by") {
        rest = r.trim_start();
    }
    let (k_str, rest) = match split_num_prefix(rest) {
        Some(pair) => pair,
        None => return Ok(None),
    };
    let center = match parse_optional_about(rest)? {
        Some(c) => c,
        None => return Ok(None),
    };
    let factor = parse_move_number(k_str)?;
    Ok(Some(PlaneMove::Dilate { factor, center }))
}

fn move_of(step: &Value) -> Result<PlaneMove, MathError> {
    let raw = match step {
        Value::Text(s) => s,
        _ => {
            return Err(MathError::DomainError(
                "image moves must be text instructions, such as \"translate 3, -2\".".to_string(),
            ));
        }
    };
    if raw.len() > MAX_MOVE_STR_LEN {
        return Err(MathError::DomainError(format!(
            "image move text is too long (max {} bytes).",
            MAX_MOVE_STR_LEN
        )));
    }
    let normalized = raw.trim().to_lowercase().replace('\u{2212}', "-");

    if let Some(mv) = parse_translate(&normalized)? {
        return Ok(mv);
    }
    if let Some(mv) = parse_reflect(&normalized)? {
        return Ok(mv);
    }
    if let Some(mv) = parse_rotate(&normalized)? {
        return Ok(mv);
    }
    if let Some(mv) = parse_dilate(&normalized)? {
        return Ok(mv);
    }

    Err(MathError::DomainError(format!(
        "image does not know the move \"{}\". It knows: \"translate 3, -2\", \"reflect over the x-axis\" (the y-axis, y = x, y = -x, x = 2, y = -1), \"rotate 90\" (180, 270, clockwise, about (1, 2)) and \"dilate 2\" (about (1, 2)).",
        raw
    )))
}

fn apply_move(p: Pt, mv: &PlaneMove) -> Result<Pt, MathError> {
    use math_engine_core::school::shapes::{check_dilation, check_rigid_transform, check_translate, RigidKind};
    match mv {
        PlaneMove::Translate(a, b) => {
            let ox = add_checked(p.0.clone(), a.clone(), "image")?;
            let oy = add_checked(p.1.clone(), b.clone(), "image")?;
            math_engine_core::certified!(
                check_translate(
                    &p.0.to_ratio(),
                    &p.1.to_ratio(),
                    &a.to_ratio(),
                    &b.to_ratio(),
                    &ox.to_ratio(),
                    &oy.to_ratio(),
                ),
                "image translate failed proved check"
            );
            Ok((ox, oy))
        }
        PlaneMove::ReflectXAxis => {
            let (ox, oy) = (p.0.clone(), -p.1.clone());
            math_engine_core::certified!(
                check_rigid_transform(
                    RigidKind::ReflectX,
                    &p.0.to_ratio(),
                    &p.1.to_ratio(),
                    &ox.to_ratio(),
                    &oy.to_ratio(),
                ),
                "image reflect x-axis failed proved rigid check"
            );
            Ok((ox, oy))
        }
        PlaneMove::ReflectYAxis => {
            let (ox, oy) = (-p.0.clone(), p.1.clone());
            math_engine_core::certified!(
                check_rigid_transform(
                    RigidKind::ReflectY,
                    &p.0.to_ratio(),
                    &p.1.to_ratio(),
                    &ox.to_ratio(),
                    &oy.to_ratio(),
                ),
                "image reflect y-axis failed proved rigid check"
            );
            Ok((ox, oy))
        }
        PlaneMove::ReflectYX => {
            let (ox, oy) = (p.1.clone(), p.0.clone());
            math_engine_core::certified!(
                check_rigid_transform(
                    RigidKind::ReflectYX,
                    &p.0.to_ratio(),
                    &p.1.to_ratio(),
                    &ox.to_ratio(),
                    &oy.to_ratio(),
                ),
                "image reflect y=x failed proved rigid check"
            );
            Ok((ox, oy))
        }
        PlaneMove::ReflectYNegX => {
            let (ox, oy) = (-p.1.clone(), -p.0.clone());
            math_engine_core::certified!(
                check_rigid_transform(
                    RigidKind::ReflectYX,
                    &p.0.to_ratio(),
                    &p.1.to_ratio(),
                    &p.1.to_ratio(),
                    &p.0.to_ratio(),
                ) && check_rigid_transform(
                    RigidKind::Rot180,
                    &p.1.to_ratio(),
                    &p.0.to_ratio(),
                    &ox.to_ratio(),
                    &oy.to_ratio(),
                ),
                "image reflect y=-x failed proved rigid check"
            );
            Ok((ox, oy))
        }
        PlaneMove::ReflectVertical(c) => {
            let two_c = mul_checked(c.clone(), Rational::from_i64(2), "image")?;
            Ok((sub_checked(two_c, p.0, "image")?, p.1))
        }
        PlaneMove::ReflectHorizontal(e) => {
            let two_e = mul_checked(e.clone(), Rational::from_i64(2), "image")?;
            Ok((p.0, sub_checked(two_e, p.1, "image")?))
        }
        PlaneMove::Rotate {
            quarter_turns,
            center,
        } => {
            let dx = sub_checked(p.0, center.0.clone(), "image")?;
            let dy = sub_checked(p.1, center.1.clone(), "image")?;
            let (rx, ry) = match quarter_turns {
                1 => (-dy.clone(), dx.clone()),
                2 => (-dx.clone(), -dy.clone()),
                3 => (dy.clone(), -dx.clone()),
                _ => (dx.clone(), dy.clone()),
            };
            if let Some(kind) = match quarter_turns {
                1 => Some(RigidKind::Rot90),
                2 => Some(RigidKind::Rot180),
                3 => Some(RigidKind::Rot270),
                _ => None,
            } {
                math_engine_core::certified!(
                    check_rigid_transform(
                        kind,
                        &dx.to_ratio(),
                        &dy.to_ratio(),
                        &rx.to_ratio(),
                        &ry.to_ratio(),
                    ),
                    "image rotation failed proved rigid check"
                );
            }
            Ok((
                add_checked(rx, center.0.clone(), "image")?,
                add_checked(ry, center.1.clone(), "image")?,
            ))
        }
        PlaneMove::Dilate { factor, center } => {
            let dx = sub_checked(p.0.clone(), center.0.clone(), "image")?;
            let dy = sub_checked(p.1.clone(), center.1.clone(), "image")?;
            let sx = mul_checked(dx, factor.clone(), "image")?;
            let sy = mul_checked(dy, factor.clone(), "image")?;
            let ox = add_checked(sx, center.0.clone(), "image")?;
            let oy = add_checked(sy, center.1.clone(), "image")?;
            if !factor.is_zero() {
                math_engine_core::certified!(
                    check_dilation(
                        &center.0.to_ratio(),
                        &center.1.to_ratio(),
                        &factor.to_ratio(),
                        &p.0.to_ratio(),
                        &p.1.to_ratio(),
                        &ox.to_ratio(),
                        &oy.to_ratio(),
                    ),
                    "image dilation failed proved check"
                );
            }
            Ok((ox, oy))
        }
    }
}

fn image(args: &[Value]) -> Result<Value, MathError> {
    if args.is_empty() {
        return Err(MathError::DomainError(IMAGE_POINTS_HOW.to_string()));
    }
    let (one, points) = moved_points(&args[0])?;
    if args.len() < 2 {
        return Err(MathError::DomainError(IMAGE_MOVES_HOW.to_string()));
    }
    let move_args = &args[1..];
    if move_args.len() > MAX_IMAGE_MOVES {
        return Err(MathError::DomainError(format!(
            "image supports at most {} moves at once.",
            MAX_IMAGE_MOVES
        )));
    }
    let mut moves = Vec::with_capacity(move_args.len());
    for step in move_args {
        moves.push(move_of(step)?);
    }

    let mut out = Vec::with_capacity(points.len());
    for mut p in points {
        for mv in &moves {
            p = apply_move(p, mv)?;
        }
        out.push(Value::Point(math_engine_core::Point { x: p.0, y: p.1 }));
    }

    if one {
        match out.into_iter().next() {
            Some(pt) => Ok(pt),
            None => Err(MathError::DomainError(IMAGE_POINTS_HOW.to_string())),
        }
    } else {
        Ok(Value::List(out))
    }
}
