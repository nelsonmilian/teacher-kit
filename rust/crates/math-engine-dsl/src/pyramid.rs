use crate::classroom::{error, list};
use crate::data::rational;
use math_engine_core::{MathError, Rational, Value};

const MAX_ROWS: usize = 32;
const MAX_BITS: u64 = 4096;
const MAX_TEXT_LEN: usize = 2048;
const HOW: &str = "bricks takes the rows of a number pyramid from the top down, one brick more in each, with \"\" for a brick to find: [[\"\"], [\"\", \"\"], [3, 5, 4]].";

/// A number of the pyramid, held to the size it is worked out in.
fn check_bits(value: Rational) -> Result<Rational, MathError> {
    crate::helpers::within_bits(&value, MAX_BITS, "bricks")?;
    Ok(value)
}

fn parse_brick(brick: &Value) -> Result<Option<Rational>, MathError> {
    match brick {
        Value::Text(s) if s.is_empty() || s == "?" => Ok(None),
        Value::Text(s) => {
            if s.len() > MAX_TEXT_LEN {
                return Err(error("bricks: number grew too large to solve exactly."));
            }
            let r = Rational::parse(s.trim()).map_err(|_| error(HOW))?;
            Ok(Some(check_bits(r)?))
        }
        other => Ok(Some(check_bits(rational(other).map_err(|_| error(HOW))?)?)),
    }
}

fn pascal_triangle(size: usize) -> Result<Vec<Vec<i64>>, MathError> {
    let mut table: Vec<Vec<i64>> = Vec::with_capacity(size);
    for n in 0..size {
        let mut row = vec![1i64; n + 1];
        for j in 1..n {
            row[j] = table[n - 1][j - 1]
                .checked_add(table[n - 1][j])
                .ok_or_else(|| error("bricks: pyramid has too many rows."))?;
        }
        table.push(row);
    }
    Ok(table)
}

pub fn bricks(raw: &Value) -> Result<Value, MathError> {
    let raw_rows = list(raw).map_err(|_| error(HOW))?;
    let size = raw_rows.len();
    if size < 2 {
        return Err(error(HOW));
    }
    if size > MAX_ROWS {
        return Err(error("bricks: pyramid has too many rows (max 32)."));
    }
    let mut rows: Vec<&[Value]> = Vec::with_capacity(size);
    for (r, row_val) in raw_rows.iter().enumerate() {
        let row = list(row_val).map_err(|_| error(HOW))?;
        if row.len() != r + 1 {
            return Err(error(HOW));
        }
        rows.push(row);
    }

    let pascal = pascal_triangle(size)?;
    let mut lines: Vec<Vec<Rational>> = Vec::new();
    for (r, row) in rows.iter().enumerate() {
        let h = size - 1 - r;
        for (at, brick) in row.iter().enumerate() {
            if let Some(val) = parse_brick(brick)? {
                let mut line = vec![Rational::zero(); size + 1];
                for (j, &coeff) in pascal[h].iter().enumerate() {
                    line[at + j] = Rational::from_i64(coeff);
                }
                line[size] = val;
                lines.push(line);
            }
        }
    }

    let mut row = 0usize;
    for col in 0..size {
        if row >= lines.len() {
            break;
        }
        let pivot = match (row..lines.len()).find(|&i| !lines[i][col].is_zero()) {
            Some(p) => p,
            None => continue,
        };
        lines.swap(row, pivot);
        let by = lines[row][col].clone();
        lines[row][col] = Rational::one();
        for x in &mut lines[row][(col + 1)..=size] {
            if !x.is_zero() {
                *x = check_bits(x.checked_div(&by)?)?;
            }
        }
        for j in 0..lines.len() {
            if j == row || lines[j][col].is_zero() {
                continue;
            }
            let times = lines[j][col].clone();
            lines[j][col] = Rational::zero();
            for k in (col + 1)..=size {
                if !lines[row][k].is_zero() {
                    let next = lines[j][k].clone() - lines[row][k].clone() * times.clone();
                    lines[j][k] = check_bits(next)?;
                }
            }
        }
        row += 1;
    }

    if lines
        .iter()
        .any(|l| l[..size].iter().all(Rational::is_zero) && !l[size].is_zero())
    {
        return Err(error("bricks: no number pyramid has these bricks. Each brick is the sum of the two under it."));
    }
    if row != size {
        return Err(error("bricks: these bricks do not settle the others: more than one pyramid has them. Give one more brick."));
    }

    let mut out: Vec<Vec<Rational>> = Vec::with_capacity(size);
    out.push(lines.iter().take(size).map(|l| l[size].clone()).collect());
    for _ in 1..size {
        let under = &out[out.len() - 1];
        let mut above = Vec::with_capacity(under.len() - 1);
        for pair in under.windows(2) {
            let sum = check_bits(pair[0].clone() + pair[1].clone())?;
            math_engine_core::certified!(
                math_engine_core::school::subst::check_missing(
                    math_engine_core::school::subst::ArithOp::Add,
                    &pair[0].to_ratio(),
                    &pair[1].to_ratio(),
                    &sum.to_ratio(),
                ),
                "bricks sum failed proved missing-operand check"
            );
            above.push(sum);
        }
        out.push(above);
    }
    out.reverse();
    Ok(Value::List(
        out.into_iter()
            .map(|r| Value::List(r.into_iter().map(Value::Rational).collect()))
            .collect(),
    ))
}
