use std::fmt;

use serde::{Deserialize, Serialize};

use crate::{MathError, PiExpr, Poly, RadicalSum, Rational};

/// Exact 2D Cartesian point over Q.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Point {
    pub x: Rational,
    pub y: Rational,
}

/// Certify that `rad` is the exact nonnegative square root of `radicand >= 0`:
/// rational results pass `check_order(0 <= cr)` and `check_product(cr * cr == radicand)`;
/// irrational single-term radicals `k * sqrt(s)` pass `check_order(0 < k)` and
/// `exponents::check_radical_product(radicand, 1, k, s)` (`k^2 * s == radicand`).
fn certify_nonneg_sqrt(radicand: &Rational, rad: &RadicalSum) {
    let zero_r = Rational::zero().to_ratio();
    if let Some(cr) = rad.as_rational() {
        let cr_r = cr.to_ratio();
        crate::certified!(
            crate::school::order::check_order(&zero_r, &cr_r, crate::school::order::CmpOp::Le)
                && crate::school::fraction::check_product(&cr_r, &cr_r, &radicand.to_ratio()),
            "rational square root failed proved check"
        );
    } else {
        crate::certified!(
            (rad.terms.len()) == (1),
            "single-radicand square root must have one square-free radical term",
        );
        let (&s_rad, k) = rad.terms.iter().next().expect("nonempty radical");
        crate::certified!(s_rad > 1, "irrational radical must have radicand > 1");
        let s_rat = Rational::new(num_bigint::BigInt::from(s_rad), num_bigint::BigInt::from(1))
            .expect("unit denominator");
        crate::certified!(
            crate::school::order::check_order(&zero_r, &k.to_ratio(), crate::school::order::CmpOp::Lt)
                && crate::school::exponents::check_radical_product(
                    &radicand.to_ratio(),
                    &Rational::one().to_ratio(),
                    &k.to_ratio(),
                    &s_rat.to_ratio(),
                ),
            "irrational square root failed proved check_radical_product check"
        );
    }
}

impl Point {
    pub fn new(x: Rational, y: Rational) -> Self {
        Self { x, y }
    }

    pub fn dist(&self, other: &Self) -> Result<RadicalSum, MathError> {
        let dx = other.x.clone() - self.x.clone();
        let dy = other.y.clone() - self.y.clone();
        let d2 = dx.clone() * dx.clone() + dy.clone() * dy.clone();
        crate::certified!(
            crate::school::geometry::check_dist_sq(
                &self.x.to_ratio(),
                &self.y.to_ratio(),
                &other.x.to_ratio(),
                &other.y.to_ratio(),
                &d2.to_ratio(),
            ),
            "point dist_sq failed proved check"
        );
        let rad = RadicalSum::sqrt_rational(&d2)?;
        certify_nonneg_sqrt(&d2, &rad);
        if !dx.is_zero() && !dy.is_zero() {
            if let Some(c) = rad.as_rational() {
                crate::certified!(
                    crate::school::exponents::check_pythagoras(
                        &dx.abs().to_ratio(),
                        &dy.abs().to_ratio(),
                        &c.to_ratio(),
                    ),
                    "point dist Pythagorean triple failed proved check"
                );
            }
        }
        Ok(rad)
    }

    pub fn midpoint(&self, other: &Self) -> Result<Self, MathError> {
        let two = Rational::from_i64(2);
        let out = Self {
            x: (self.x.clone() + other.x.clone()).checked_div(&two)?,
            y: (self.y.clone() + other.y.clone()).checked_div(&two)?,
        };
        crate::certified!(
            crate::school::geometry::check_midpoint(
                &self.x.to_ratio(),
                &self.y.to_ratio(),
                &other.x.to_ratio(),
                &other.y.to_ratio(),
                &out.x.to_ratio(),
                &out.y.to_ratio(),
            ),
            "point midpoint failed proved check"
        );
        Ok(out)
    }

    /// Exact point partitioning segment `self -> other` in positive ratio `p : q`:
    /// `((q*x1 + p*x2)/(p + q), (q*y1 + p*y2)/(p + q))`.
    pub fn section_point(
        &self,
        other: &Self,
        p: &Rational,
        q: &Rational,
    ) -> Result<Self, MathError> {
        if *p <= Rational::zero() || *q <= Rational::zero() {
            return Err(MathError::DomainError(
                "section_point requires positive ratio weights p and q".into(),
            ));
        }
        let denom = p.clone() + q.clone();
        let out = Self {
            x: (q.clone() * self.x.clone() + p.clone() * other.x.clone()).checked_div(&denom)?,
            y: (q.clone() * self.y.clone() + p.clone() * other.y.clone()).checked_div(&denom)?,
        };
        crate::certified!(
            crate::school::geometry::check_section_point(
                &self.x.to_ratio(),
                &self.y.to_ratio(),
                &other.x.to_ratio(),
                &other.y.to_ratio(),
                &p.to_ratio(),
                &q.to_ratio(),
                &out.x.to_ratio(),
                &out.y.to_ratio(),
            ),
            "point section_point failed proved check"
        );
        Ok(out)
    }

    pub fn slope(&self, other: &Self) -> Result<Rational, MathError> {
        let dx = other.x.clone() - self.x.clone();
        if dx.is_zero() {
            return Err(no_slope(self, other));
        }
        let dy = other.y.clone() - self.y.clone();
        let m = dy.checked_div(&dx)?;
        crate::certified!(
            crate::school::geometry::check_slope(
                &self.x.to_ratio(),
                &self.y.to_ratio(),
                &other.x.to_ratio(),
                &other.y.to_ratio(),
                &m.to_ratio(),
            ),
            "point slope failed proved check"
        );
        Ok(m)
    }

    /// Exact slope-intercept line `y = m*x + b` as a degree <= 1 `Poly` in `'x'`.
    pub fn line_through(&self, other: &Self) -> Result<Poly, MathError> {
        let m = self.slope(other)?;
        let b = self.y.clone() - m.clone() * self.x.clone();
        let neg_one = Rational::from_i64(-1).to_ratio();
        let neg_b = (-b.clone()).to_ratio();
        let mr = m.to_ratio();
        crate::certified!(
            crate::school::geometry::check_point_on_line(
                &mr, &neg_one, &neg_b, &self.x.to_ratio(), &self.y.to_ratio(),
            ) && crate::school::geometry::check_point_on_line(
                &mr, &neg_one, &neg_b, &other.x.to_ratio(), &other.y.to_ratio(),
            ),
            "line_through failed proved point-on-line check"
        );
        Ok(Poly::new('x', vec![b, m]))
    }

    /// The line through this point with slope m, y = m*x + b, as a degree <= 1 `Poly` in `'x'`: the point is on it,
    /// by the proved point-on-line check.
    pub fn line_with_slope(&self, m: &Rational) -> Poly {
        let b = self.y.clone() - m.clone() * self.x.clone();
        crate::certified!(
            crate::school::geometry::check_point_on_line(
                &m.to_ratio(),
                &Rational::from_i64(-1).to_ratio(),
                &(-b.clone()).to_ratio(),
                &self.x.to_ratio(),
                &self.y.to_ratio(),
            ),
            "line with a slope failed proved point-on-line check"
        );
        Poly::new('x', vec![b, m.clone()])
    }

    /// The vertical line x = c through this point and another straight above or below it: c, with both points on
    /// the line by the proved point-on-line check.
    pub fn vertical_through(&self, other: &Self) -> Result<Rational, MathError> {
        if self.x != other.x || self == other {
            return Err(no_slope(self, other));
        }
        let (one, zero, c) = (Rational::one().to_ratio(), Rational::zero().to_ratio(), self.x.to_ratio());
        crate::certified!(
            crate::school::geometry::check_point_on_line(&one, &zero, &c, &self.x.to_ratio(), &self.y.to_ratio())
                && crate::school::geometry::check_point_on_line(&one, &zero, &c, &other.x.to_ratio(), &other.y.to_ratio()),
            "vertical line failed proved point-on-line check"
        );
        Ok(self.x.clone())
    }

    pub fn format_latex(&self) -> String {
        format!("({}, {})", self.x.format_latex(false), self.y.format_latex(false))
    }
}

impl fmt::Display for Point {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "({}, {})", self.x, self.y)
    }
}

/// Why two points with the same x have no slope: the line through them goes straight up, and its equation is what
/// a check gives instead. The same point twice makes no line at all.
pub(crate) fn no_slope(a: &Point, b: &Point) -> MathError {
    MathError::DomainError(if a == b {
        format!("{a} twice is one point, and a slope takes two different points.")
    } else {
        format!(
            "The line through {a} and {b} goes straight up, so it has no slope. Its equation is x = {}: Line(Point({}, {}), Point({}, {})).",
            a.x, a.x, a.y, b.x, b.y
        )
    })
}

/// Exact 2D vector over Q.
#[derive(Clone, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub struct Vector2 {
    pub dx: Rational,
    pub dy: Rational,
}

impl Vector2 {
    pub fn new(dx: Rational, dy: Rational) -> Self {
        Self { dx, dy }
    }

    pub fn add(&self, rhs: &Self) -> Self {
        let out = Self {
            dx: self.dx.clone() + rhs.dx.clone(),
            dy: self.dy.clone() + rhs.dy.clone(),
        };
        crate::certified!(
            crate::school::linalg::check_vec2_op(
                crate::school::linalg::Vec2Op::Add,
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &rhs.dx.to_ratio(),
                &rhs.dy.to_ratio(),
                &out.dx.to_ratio(),
                &out.dy.to_ratio(),
            ),
            "vector add failed proved check"
        );
        out
    }

    pub fn sub(&self, rhs: &Self) -> Self {
        let out = Self {
            dx: self.dx.clone() - rhs.dx.clone(),
            dy: self.dy.clone() - rhs.dy.clone(),
        };
        crate::certified!(
            crate::school::linalg::check_vec2_op(
                crate::school::linalg::Vec2Op::Sub,
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &rhs.dx.to_ratio(),
                &rhs.dy.to_ratio(),
                &out.dx.to_ratio(),
                &out.dy.to_ratio(),
            ),
            "vector sub failed proved check"
        );
        out
    }

    pub fn scale(&self, k: &Rational) -> Self {
        let out = Self {
            dx: self.dx.clone() * k.clone(),
            dy: self.dy.clone() * k.clone(),
        };
        crate::certified!(
            crate::school::linalg::check_vec2_scale(
                &k.to_ratio(),
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &out.dx.to_ratio(),
                &out.dy.to_ratio(),
            ),
            "vector scale failed proved check"
        );
        out
    }

    pub fn dot(&self, rhs: &Self) -> Rational {
        let out = self.dx.clone() * rhs.dx.clone() + self.dy.clone() * rhs.dy.clone();
        crate::certified!(
            crate::school::linalg::check_vec2_dot(
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &rhs.dx.to_ratio(),
                &rhs.dy.to_ratio(),
                &out.to_ratio(),
            ),
            "vector dot failed proved check"
        );
        out
    }

    pub fn cross(&self, rhs: &Self) -> Rational {
        let out = self.dx.clone() * rhs.dy.clone() - self.dy.clone() * rhs.dx.clone();
        crate::certified!(
            crate::school::linalg::check_vec2_cross(
                &self.dx.to_ratio(),
                &self.dy.to_ratio(),
                &rhs.dx.to_ratio(),
                &rhs.dy.to_ratio(),
                &out.to_ratio(),
            ),
            "vector cross failed proved check"
        );
        out
    }

    /// The length of the vector: the exact nonnegative square root of dx² + dy², held to the proved root check.
    pub fn magnitude(&self) -> Result<RadicalSum, MathError> {
        let sum = self.dx.clone() * self.dx.clone() + self.dy.clone() * self.dy.clone();
        let rad = RadicalSum::sqrt_rational(&sum)?;
        certify_nonneg_sqrt(&sum, &rad);
        Ok(rad)
    }

    pub fn format_latex(&self) -> String {
        format!(
            "\\langle {}, {} \\rangle",
            self.dx.format_latex(false),
            self.dy.format_latex(false)
        )
    }
}

impl fmt::Display for Vector2 {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "<{}, {}>", self.dx, self.dy)
    }
}

/// Exact area of a simple polygon from ordered vertices using the Shoelace formula.
pub fn polygon_area(points: &[Point]) -> Result<Rational, MathError> {
    if points.len() < 3 {
        return Err(MathError::DomainError(
            "polygon area requires at least 3 vertices".into(),
        ));
    }
    let mut sum = Rational::zero();
    for i in 0..points.len() {
        let a = &points[i];
        let b = &points[(i + 1) % points.len()];
        sum = sum + (a.x.clone() * b.y.clone() - b.x.clone() * a.y.clone());
    }
    let area = sum.abs().checked_div(&Rational::from_i64(2))?;
    let xs: Vec<_> = points.iter().map(|p| p.x.to_ratio()).collect();
    let ys: Vec<_> = points.iter().map(|p| p.y.to_ratio()).collect();
    crate::certified!(
        crate::school::mensuration::check_shoelace_area(&xs, &ys, &area.to_ratio()),
        "polygon_area failed proved shoelace check"
    );
    Ok(area)
}

/// Classify the relation between two non-vertical lines by their slopes (`m1`, `m2`).
pub fn line_relation(m1: &Rational, m2: &Rational) -> &'static str {
    let r1 = m1.to_ratio();
    let r2 = m2.to_ratio();
    if *m1 == *m2 {
        crate::certified!(
            crate::school::geometry::check_line_rel(
                crate::school::geometry::LineRel::Parallel,
                &r1,
                &r2,
            ),
            "parallel line_relation failed proved check"
        );
        "parallel"
    } else if m1.clone() * m2.clone() == Rational::from_i64(-1) {
        crate::certified!(
            crate::school::geometry::check_line_rel(
                crate::school::geometry::LineRel::Perpendicular,
                &r1,
                &r2,
            ),
            "perpendicular line_relation failed proved check"
        );
        "perpendicular"
    } else {
        crate::certified!(
            !crate::school::geometry::check_line_rel(
                crate::school::geometry::LineRel::Parallel,
                &r1,
                &r2,
            ) && !crate::school::geometry::check_line_rel(
                crate::school::geometry::LineRel::Perpendicular,
                &r1,
                &r2,
            ),
            "intersecting line_relation failed proved check"
        );
        "intersecting"
    }
}

/// Exact area of a rectangle with positive length and width.
pub fn rect_area(length: &Rational, width: &Rational) -> Result<Rational, MathError> {
    if *length <= Rational::zero() || *width <= Rational::zero() {
        return Err(MathError::DomainError(
            "rect_area requires positive length and width".into(),
        ));
    }
    let area = length.clone() * width.clone();
    crate::certified!(
        crate::school::mensuration::check_rect_area(
            &length.to_ratio(),
            &width.to_ratio(),
            &area.to_ratio(),
        ),
        "rect_area failed proved check"
    );
    Ok(area)
}

/// Exact area of a triangle with positive base and height.
pub fn triangle_area(base: &Rational, height: &Rational) -> Result<Rational, MathError> {
    if *base <= Rational::zero() || *height <= Rational::zero() {
        return Err(MathError::DomainError(
            "triangle_area requires positive base and height".into(),
        ));
    }
    let area = (base.clone() * height.clone()).checked_div(&Rational::from_i64(2))?;
    crate::certified!(
        crate::school::mensuration::check_triangle_area(
            &base.to_ratio(),
            &height.to_ratio(),
            &area.to_ratio(),
        ),
        "triangle_area failed proved check"
    );
    Ok(area)
}

/// Exact area of a trapezoid with positive bases `b1`, `b2` and positive height.
pub fn trapezoid_area(
    b1: &Rational,
    b2: &Rational,
    height: &Rational,
) -> Result<Rational, MathError> {
    if *b1 <= Rational::zero() || *b2 <= Rational::zero() || *height <= Rational::zero() {
        return Err(MathError::DomainError(
            "trapezoid_area requires positive bases and height".into(),
        ));
    }
    let area = ((b1.clone() + b2.clone()) * height.clone()).checked_div(&Rational::from_i64(2))?;
    crate::certified!(
        crate::school::mensuration::check_trapezoid_area(
            &b1.to_ratio(),
            &b2.to_ratio(),
            &height.to_ratio(),
            &area.to_ratio(),
        ),
        "trapezoid_area failed proved check"
    );
    Ok(area)
}

/// Classify a triangle by its three positive side lengths (`"equilateral"`, `"isosceles"`, or `"scalene"`).
pub fn triangle_class(
    a: &Rational,
    b: &Rational,
    c: &Rational,
) -> Result<&'static str, MathError> {
    if *a <= Rational::zero() || *b <= Rational::zero() || *c <= Rational::zero() {
        return Err(MathError::DomainError(
            "triangle_class requires positive side lengths".into(),
        ));
    }
    if a.clone() + b.clone() <= *c
        || a.clone() + c.clone() <= *b
        || b.clone() + c.clone() <= *a
    {
        return Err(MathError::DomainError(
            "side lengths do not satisfy the triangle inequality".into(),
        ));
    }
    let (kind, label) = if a == b && b == c {
        (crate::school::shapes::TriangleKind::Equilateral, "equilateral")
    } else if a == b || b == c || a == c {
        (crate::school::shapes::TriangleKind::Isosceles, "isosceles")
    } else {
        (crate::school::shapes::TriangleKind::Scalene, "scalene")
    };
    crate::certified!(
        crate::school::shapes::check_triangle_class(
            &a.to_ratio(),
            &b.to_ratio(),
            &c.to_ratio(),
            kind,
        ),
        "triangle_class failed proved check"
    );
    Ok(label)
}

/// Exact perimeter of a polygon given positive side lengths.
pub fn polygon_perimeter(sides: &[Rational]) -> Result<Rational, MathError> {
    if sides.is_empty() {
        return Err(MathError::DomainError(
            "polygon_perimeter requires at least one side".into(),
        ));
    }
    let mut total = Rational::zero();
    for s in sides {
        if *s <= Rational::zero() {
            return Err(MathError::DomainError(
                "polygon_perimeter requires positive side lengths".into(),
            ));
        }
        total = total + s.clone();
    }
    let sr: Vec<_> = sides.iter().map(Rational::to_ratio).collect();
    crate::certified!(
        crate::school::mensuration::check_perimeter(&sr, &total.to_ratio()),
        "polygon_perimeter failed proved check"
    );
    Ok(total)
}

/// Exact volume of a prism or cylinder (`base_area * height`, both positive).
pub fn prism_volume(base_area: &Rational, height: &Rational) -> Result<Rational, MathError> {
    if *base_area <= Rational::zero() || *height <= Rational::zero() {
        return Err(MathError::DomainError(
            "prism_volume requires positive base_area and height".into(),
        ));
    }
    let vol = base_area.clone() * height.clone();
    crate::certified!(
        crate::school::mensuration::check_prism_volume(
            &base_area.to_ratio(),
            &height.to_ratio(),
            &vol.to_ratio(),
        ),
        "prism_volume failed proved check"
    );
    Ok(vol)
}

/// Exact surface area of a rectangular prism `2 * (l*w + l*h + w*h)` for positive `l, w, h`.
pub fn box_surface_area(
    l: &Rational,
    w: &Rational,
    h: &Rational,
) -> Result<Rational, MathError> {
    if *l <= Rational::zero() || *w <= Rational::zero() || *h <= Rational::zero() {
        return Err(MathError::DomainError(
            "box_surface_area requires positive length, width, and height".into(),
        ));
    }
    let sa = Rational::from_i64(2)
        * (l.clone() * w.clone() + l.clone() * h.clone() + w.clone() * h.clone());
    crate::certified!(
        crate::school::mensuration::check_box_surface_area(
            &l.to_ratio(),
            &w.to_ratio(),
            &h.to_ratio(),
            &sa.to_ratio(),
        ),
        "box_surface_area failed proved check"
    );
    Ok(sa)
}

/// Exact volume of a pyramid or cone `(base_area * height) / 3` for positive `base_area, height`.
pub fn pyramid_volume(base_area: &Rational, height: &Rational) -> Result<Rational, MathError> {
    if *base_area <= Rational::zero() || *height <= Rational::zero() {
        return Err(MathError::DomainError(
            "pyramid_volume requires positive base_area and height".into(),
        ));
    }
    let vol = (base_area.clone() * height.clone()).checked_div(&Rational::from_i64(3))?;
    crate::certified!(
        crate::school::mensuration::check_pyramid_volume(
            &base_area.to_ratio(),
            &height.to_ratio(),
            &vol.to_ratio(),
        ),
        "pyramid_volume failed proved check"
    );
    Ok(vol)
}

/// Exact complementary (`90 - alpha`) or supplementary (`180 - alpha`) partner of a positive angle.
pub fn angle_pair(kind: &str, alpha: &Rational) -> Result<Rational, MathError> {
    let (pair_kind, target) = match kind {
        "complementary" | "complement" => (
            crate::school::geometry::AnglePairKind::Complementary,
            Rational::from_i64(90),
        ),
        "supplementary" | "supplement" => (
            crate::school::geometry::AnglePairKind::Supplementary,
            Rational::from_i64(180),
        ),
        _ => {
            return Err(MathError::DomainError(
                "angle_pair kind must be \"complementary\" or \"supplementary\"".into(),
            ))
        }
    };
    if *alpha <= Rational::zero() || *alpha >= target {
        return Err(MathError::DomainError(
            "angle must lie strictly between 0 and the pair sum".into(),
        ));
    }
    let beta = target - alpha.clone();
    crate::certified!(
        crate::school::geometry::check_angle_pair(pair_kind, &alpha.to_ratio(), &beta.to_ratio()),
        "angle_pair failed proved check"
    );
    Ok(beta)
}

/// Exact interior angle sum `(n - 2) * 180` degrees for an `n`-gon (`n >= 3`).
pub fn polygon_angle_sum(n: u32) -> Result<u64, MathError> {
    if n < 3 {
        return Err(MathError::DomainError(
            "polygon_angle_sum requires n >= 3".into(),
        ));
    }
    let total = u64::from(n - 2)
        .checked_mul(180)
        .ok_or_else(|| MathError::Overflow("polygon_angle_sum overflow".into()))?;
    crate::certified!(
        crate::school::geometry::check_polygon_angle_sum(n, total),
        "polygon_angle_sum failed proved check"
    );
    Ok(total)
}

/// Check SSS triangle similarity between corresponding positive side triples `(a1,b1,c1)` and `(a2,b2,c2)`,
/// returning the positive scale factor `k` (`a2 = k*a1`, etc.) or `None` if not similar.
pub fn similar_sss(
    a1: &Rational,
    b1: &Rational,
    c1: &Rational,
    a2: &Rational,
    b2: &Rational,
    c2: &Rational,
) -> Result<Option<Rational>, MathError> {
    for s in [a1, b1, c1, a2, b2, c2] {
        if *s <= Rational::zero() {
            return Err(MathError::DomainError(
                "similar_sss requires positive side lengths".into(),
            ));
        }
    }
    let k = a2.checked_div(a1)?;
    let same = k.clone() * b1.clone() == *b2 && k.clone() * c1.clone() == *c2;
    crate::certified!(
        crate::school::shapes::check_similar_sss(
            &a1.to_ratio(),
            &b1.to_ratio(),
            &c1.to_ratio(),
            &a2.to_ratio(),
            &b2.to_ratio(),
            &c2.to_ratio(),
            &k.to_ratio(),
        ) == same,
        "similar_sss failed proved check"
    );
    Ok(if same { Some(k) } else { None })
}

/// Exact hypotenuse `sqrt(a^2 + b^2)` of a right triangle with positive legs `a` and `b`.
/// Rational results pass `exponents::check_pythagoras`; irrational results pass
/// `fraction::check_product`/`check_sum` (`a^2 + b^2 == c2`) and `exponents::check_radical_product`
/// (`k^2 * s == a^2 + b^2`, `k > 0`) on the returned `RadicalSum`.
pub fn hypotenuse(a: &Rational, b: &Rational) -> Result<RadicalSum, MathError> {
    if *a <= Rational::zero() || *b <= Rational::zero() {
        return Err(MathError::DomainError(
            "hypotenuse requires positive leg lengths".into(),
        ));
    }
    let a2 = a.clone() * a.clone();
    let b2 = b.clone() * b.clone();
    let c2 = a2.clone() + b2.clone();
    crate::certified!(
        crate::school::fraction::check_product(&a.to_ratio(), &a.to_ratio(), &a2.to_ratio())
            && crate::school::fraction::check_product(&b.to_ratio(), &b.to_ratio(), &b2.to_ratio())
            && crate::school::fraction::check_sum(&a2.to_ratio(), &b2.to_ratio(), &c2.to_ratio()),
        "hypotenuse squared-leg sum failed proved check"
    );
    let c = RadicalSum::sqrt_rational(&c2)?;
    certify_nonneg_sqrt(&c2, &c);
    if let Some(cr) = c.as_rational() {
        crate::certified!(
            crate::school::exponents::check_pythagoras(
                &a.to_ratio(),
                &b.to_ratio(),
                &cr.to_ratio(),
            ),
            "hypotenuse failed proved Pythagorean check"
        );
    }
    Ok(c)
}

/// Decide whether point `pt` lies on the circle with center `center` and positive radius `r`.
pub fn point_on_circle(center: &Point, r: &Rational, pt: &Point) -> Result<bool, MathError> {
    if *r <= Rational::zero() {
        return Err(MathError::DomainError(
            "point_on_circle requires positive radius".into(),
        ));
    }
    let dx = pt.x.clone() - center.x.clone();
    let dy = pt.y.clone() - center.y.clone();
    let on = dx.clone() * dx + dy.clone() * dy == r.clone() * r.clone();
    crate::certified!(
        (crate::school::shapes::check_point_on_circle(
            &center.x.to_ratio(),
            &center.y.to_ratio(),
            &r.to_ratio(),
            &pt.x.to_ratio(),
            &pt.y.to_ratio(),
        )) == (on),
        "point_on_circle failed proved check",
    );
    Ok(on)
}

/// Exact arc/sector portion `(angle_deg / 360) * total` for `0 <= angle_deg <= 360` and `total > 0`.
pub fn arc_sector(angle_deg: &Rational, total: &Rational) -> Result<Rational, MathError> {
    if *total <= Rational::zero() {
        return Err(MathError::DomainError(
            "arc_sector requires positive total circumference or area".into(),
        ));
    }
    if angle_deg.is_negative() || *angle_deg > Rational::from_i64(360) {
        return Err(MathError::DomainError(
            "arc_sector requires 0 <= angle_deg <= 360".into(),
        ));
    }
    let part = (angle_deg.clone() * total.clone()).checked_div(&Rational::from_i64(360))?;
    crate::certified!(
        crate::school::shapes::check_circle_arc_sector(
            &angle_deg.to_ratio(),
            &total.to_ratio(),
            &part.to_ratio(),
        ),
        "arc_sector failed proved check"
    );
    Ok(part)
}

/// Average rate of change `(y2 - y1) / (x2 - x1)` for `x1 != x2`, certified by `series::check_avg_rate`.
pub fn avg_rate(
    x1: &Rational,
    y1: &Rational,
    x2: &Rational,
    y2: &Rational,
) -> Result<Rational, MathError> {
    if x1 == x2 {
        return Err(MathError::DomainError(
            "avg_rate requires x1 != x2".into(),
        ));
    }
    let rate = (y2.clone() - y1.clone()).checked_div(&(x2.clone() - x1.clone()))?;
    crate::certified!(
        crate::school::series::check_avg_rate(
            &x1.to_ratio(),
            &y1.to_ratio(),
            &x2.to_ratio(),
            &y2.to_ratio(),
            &rate.to_ratio(),
        ),
        "avg_rate failed proved check"
    );
    Ok(rate)
}

/// Evaluate exact affine model `rate * x + base`, certified by `series::check_affine_model`.
pub fn affine_model(rate: &Rational, x: &Rational, base: &Rational) -> Rational {
    let total = rate.clone() * x.clone() + base.clone();
    crate::certified!(
        crate::school::series::check_affine_model(
            &rate.to_ratio(),
            &x.to_ratio(),
            &base.to_ratio(),
            &total.to_ratio(),
        ),
        "affine_model failed proved check"
    );
    total
}

/// Exact circle circumference `2 * r * pi` and area `r^2 * pi` for positive radius `r`,
/// certified by `school::mensuration::check_circle_measure`.
fn circle_measures(radius: &Rational) -> Result<(Rational, Rational), MathError> {
    if *radius <= Rational::zero() {
        return Err(MathError::DomainError(
            "circle measurement requires a positive radius".into(),
        ));
    }
    let circ_pi = Rational::from_i64(2) * radius.clone();
    let area_pi = radius.clone() * radius.clone();
    crate::certified!(
        crate::school::mensuration::check_circle_measure(
            &radius.to_ratio(),
            &circ_pi.to_ratio(),
            &area_pi.to_ratio(),
        ),
        "circle measurement failed proved check_circle_measure check"
    );
    Ok((circ_pi, area_pi))
}

pub fn circle_circumference(radius: &Rational) -> Result<PiExpr, MathError> {
    let (circ_pi, _) = circle_measures(radius)?;
    Ok(PiExpr::pi_multiple(circ_pi))
}

pub fn circle_area(radius: &Rational) -> Result<PiExpr, MathError> {
    let (_, area_pi) = circle_measures(radius)?;
    Ok(PiExpr::pi_multiple(area_pi))
}

/// Exact right-cylinder volume `r^2 * h * pi` and surface area `2 * (r^2 + r * h) * pi`,
/// certified by `school::mensuration::check_cylinder_measure`.
fn cylinder_measures(radius: &Rational, height: &Rational) -> Result<(Rational, Rational), MathError> {
    if *radius <= Rational::zero() || *height <= Rational::zero() {
        return Err(MathError::DomainError(
            "cylinder measurement requires positive radius and height".into(),
        ));
    }
    let r2 = radius.clone() * radius.clone();
    let vol_pi = r2.clone() * height.clone();
    let sa_pi = Rational::from_i64(2) * (r2 + radius.clone() * height.clone());
    crate::certified!(
        crate::school::mensuration::check_cylinder_measure(
            &radius.to_ratio(),
            &height.to_ratio(),
            &vol_pi.to_ratio(),
            &sa_pi.to_ratio(),
        ),
        "cylinder measurement failed proved check_cylinder_measure check"
    );
    Ok((vol_pi, sa_pi))
}

pub fn cylinder_volume(radius: &Rational, height: &Rational) -> Result<PiExpr, MathError> {
    let (vol_pi, _) = cylinder_measures(radius, height)?;
    Ok(PiExpr::pi_multiple(vol_pi))
}

pub fn cylinder_surface_area(radius: &Rational, height: &Rational) -> Result<PiExpr, MathError> {
    let (_, sa_pi) = cylinder_measures(radius, height)?;
    Ok(PiExpr::pi_multiple(sa_pi))
}

/// Exact right-cone volume `(1/3) * r^2 * h * pi`, certified by `school::mensuration::check_cone_volume_pi`.
pub fn cone_volume(radius: &Rational, height: &Rational) -> Result<PiExpr, MathError> {
    if *radius <= Rational::zero() || *height <= Rational::zero() {
        return Err(MathError::DomainError(
            "cone_volume requires positive radius and height".into(),
        ));
    }
    let vol_pi = (radius.clone() * radius.clone() * height.clone())
        .checked_div(&Rational::from_i64(3))?;
    crate::certified!(
        crate::school::mensuration::check_cone_volume_pi(
            &radius.to_ratio(),
            &height.to_ratio(),
            &vol_pi.to_ratio(),
        ),
        "cone_volume failed proved check_cone_volume_pi check"
    );
    Ok(PiExpr::pi_multiple(vol_pi))
}

/// Exact sphere volume `(4/3) * r^3 * pi` and surface area `4 * r^2 * pi`,
/// certified by `school::mensuration::check_sphere_measure`.
fn sphere_measures(radius: &Rational) -> Result<(Rational, Rational), MathError> {
    if *radius <= Rational::zero() {
        return Err(MathError::DomainError(
            "sphere measurement requires a positive radius".into(),
        ));
    }
    let r2 = radius.clone() * radius.clone();
    let r3 = r2.clone() * radius.clone();
    let vol_pi = (Rational::from_i64(4) * r3).checked_div(&Rational::from_i64(3))?;
    let sa_pi = Rational::from_i64(4) * r2;
    crate::certified!(
        crate::school::mensuration::check_sphere_measure(
            &radius.to_ratio(),
            &vol_pi.to_ratio(),
            &sa_pi.to_ratio(),
        ),
        "sphere measurement failed proved check_sphere_measure check"
    );
    Ok((vol_pi, sa_pi))
}

pub fn sphere_volume(radius: &Rational) -> Result<PiExpr, MathError> {
    let (vol_pi, _) = sphere_measures(radius)?;
    Ok(PiExpr::pi_multiple(vol_pi))
}

pub fn sphere_surface_area(radius: &Rational) -> Result<PiExpr, MathError> {
    let (_, sa_pi) = sphere_measures(radius)?;
    Ok(PiExpr::pi_multiple(sa_pi))
}
