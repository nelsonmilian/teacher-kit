//! Every function and method the language knows, in one place: how many values each takes, and what the evaluator
//! does with its values before it runs. A method is named with its dot, `.add`. The checker of a program's names
//! (`analyze`), the evaluator (`eval`) and the list functions read this table; a function added to the language is
//! added here, and nowhere else is a list of names kept.
use std::collections::HashMap;
use std::sync::OnceLock;

/// A function or method of the language: the fewest and the most values it takes (no most: any number), and what
/// the evaluator does first.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Builtin {
    pub min: usize,
    pub max: Option<usize>,
    flags: u16,
}

impl Builtin {
    pub fn has(self, flag: u16) -> bool {
        self.flags & flag != 0
    }
}

/// Works with what calculus and roots give, which may have no exact value: a decimal inside it is allowed only where
/// the check rounds it.
pub(crate) const CALCULUS: u16 = 1 << 0;
/// Rounds what is inside it, so a decimal worked out within it is allowed.
pub(crate) const ROUNDS: u16 = 1 << 1;
/// Reads a picture's labels as they are written: "£1" is a coin, not the amount 1.
pub(crate) const AS_WRITTEN: u16 = 1 << 2;
/// Reads a table of the picture or the given as a record of named values.
pub(crate) const RECORD: u16 = 1 << 3;
/// Reads a number written as text, "2.5", as the number.
pub(crate) const NUMBER_TEXT: u16 = 1 << 4;
/// A method that, called on a number, reads a number written as text as the number.
pub(crate) const NUMBER_TEXT_ON_NUMBER: u16 = 1 << 5;
/// Reads its first value, written as text, as a number: rounded("2.45", 0.1).
pub(crate) const TEXT_FIRST: u16 = 1 << 6;
/// Takes a real number, and refuses a complex one by name.
pub(crate) const REAL: u16 = 1 << 7;
/// A method that is the function of the same name: x.abs() is abs(x).
pub(crate) const FUNCTION_FORM: u16 = 1 << 8;
/// Worked out by the list and word functions, `crate::lists`.
pub(crate) const LISTS: u16 = 1 << 9;

/// Each function and method by the values it takes: (fewest, most, names).
const ARITY: &[(usize, Option<usize>, &[&str])] = &[
    (0, Some(2), &[
        "normal"
    ]),
    (0, None, &[
        "record", "set", "SetOf"
    ]),
    (1, Some(1), &[
        ".abs", "abs", "acos", "acos.all", ".always", ".anyForm", ".arg", "asin", "asin.all", "asymptotes", "atan",
        "atan.all", ".borda", ".bottom", "bricks", "building", ".ceil", "ceil", "chiSquare", "circle_area",
        "circle_circumference", "coin", ".colors", ".colTotals",
        "Complex.root", ".complexRoots", ".condorcet", ".conj", "conj", ".connected", ".constant", ".contrapositive",
        ".converse", "corners", "cos", "cot", ".count", "count_groups", ".critical", "csc", ".decimal", "deg",
        "degrees", ".det", "det", ".domain", "Election", "exp", "expanded", "extra", "factorial", "fits", "flat",
        ".floor", "floor", "folds", ".function", "Groups", ".im", "im", ".improper", "in_degrees", ".inDegrees",
        "inDegrees", ".inflections", ".inputs", "inv", ".inverse", "is_prime", "isolate", ".isWhole", "lastWord",
        ".leading", "len", ".length", ".letters", ".list", "ln", "Logic", ".mad", "mad", ".majority", "Matrix", ".max",
        ".maxima", ".mean", "mean", ".median", "median", ".min", ".minima", ".mixed", ".mode", "mode", "money",
        ".neg", "Network", ".not", "number", ".odd", ".oneToOne", "pairing", ".pairwise", ".paths", "Pattern",
        ".places", ".plurality", "poly_anti", "poly_deriv", "polygon_angle_sum", "polygon_area", "polygon_perimeter",
        "positionOfLargest", "positionOfSmallest", "power_roots", "primePowers", "primes", "prod",
        ".range", ".rank", ".re", "re", "Relation", ".repeated", "roman", ".roots", ".rowTotals", ".runoff",
        "sample_variance", "Schedule", "scientific", "sec", "Shape", "sides", ".sign", ".simplest", "sin", "solid",
        ".solutionType", "solve_complex", "sort", ".sorted", "sphere_surface_area", "sphere_volume", "sqrt",
        ".standard", ".subsets", ".sum", "sum", ".table", "tan", "tDist", ".termCount", ".tex", ".top", ".total",
        ".transpose", "transpose", ".tree", "Tree", ".turningPoints", "TwoWay", "variance", ".vertex", ".vertexForm",
        ".vertices", "voronoi"
    ]),
    (1, Some(2), &[
        ".antiderivative", "Complex", ".degree", ".derivative", "derivative", "divisors", ".equation", "F",
        ".factored", ".five", "Fraction", ".iqr", "known", ".name", "nthTerm", "ordinal", ".outliers", ".outputs",
        "polygon", ".q1", ".q3", "quartiles", "root", "round", "sampling", ".sd", "study", ".value", ".variance",
        "weekday", ".whiskers", ".words", "words"
    ]),
    (1, Some(3), &[
        "cut", "greatest", "least", "range", "rounded", "Time"
    ]),
    (1, Some(4), &[
        ".integral", "Point", "solve", "Vector"
    ]),
    (1, Some(9), &[
        "Piecewise"
    ]),
    (1, None, &[
        "AnyOrder", "area", "Data", "Machine", "max", "min", "Ordered", "P", "Product", "Ratio", "Sum"
    ]),
    (2, Some(2), &[
        ".above", ".and", "angle_pair", "arc_sector", "arrange", ".at", ".atLeast", ".atMost", ".below", ".beyond",
        "binomial", "choose", ".cmp", ".coef", ".colMarginal", "Complex.polar", "cond_prob", "cone_volume",
        "contains", ".cross", "cross", ".cutoff", "cylinder_surface_area", "cylinder_volume",
        "Difference", "dist", ".distance", ".div", "divide", ".dividedBy", ".dot", "dot", "endsWith", ".eq",
        "equal_share", "Equation", ".equivalent", ".exactly", "fDist", ".finish", ".first", "follows", ".frequency",
        ".ge", ".gt", ".has", "holes", "hypotenuse", ".iff", ".implies", ".in", ".intersect", "intersect", ".job",
        "join", ".late", ".le", ".letter", ".line", "Line", "line_relation", "line_through", "linreg", "log", ".lt",
        ".matches", ".meets", ".midpoint", "midpoint", ".minus", ".mod", "mod", ".mul", ".multiplicity", ".named",
        ".nand", "nearest", ".nor", ".of", ".or", ".out", ".over", ".placed", "poly_eval", "poly_gcd", "positionOf",
        ".pow", "pow", "Power", "prism_volume", "pyramid_volume", "qty", ".quotient", "Quotient", ".r", "rational",
        "rect_area", "register_balance", "relative_freq", ".relativeFrequency", ".remainder", ".rowMarginal",
        ".share", "similar_sss", ".slack", ".slope", "slope", "solve_linear", "split", ".start", "startsWith",
        ".times", ".to", "triangle_area", ".union", "unit", "unit_rate", ".until", ".xor"
    ]),
    (2, Some(3), &[
        ".add", "Every", "Inequality", "inference", ".is", "keep", "packed", ".points", "significant", "slice",
        ".solvedFor", ".sub"
    ]),
    (2, Some(4), &[
        "always", "divides", "Interval", "limit", "select"
    ]),
    (2, None, &[
        "Amount", ".as", ".chance", ".except", "gcd", "image", "lcm"
    ]),
    (3, Some(3), &[
        "affine_model", "apportion", "arith_seq", ".between", "binomial_cdf", "binomial_pmf", "box_surface_area",
        ".colCond", ".entry", "filter", "geom_seq", "integral", "is_independent", ".joint", "map", "maximum",
        "minimum", "Mixed", ".outside", "point_on_circle", "poly_int", "power", ".prefer", "proportion", ".rowCond",
        ".shortest", "simple_interest", "simulate", "solve_ineq", "trapezoid_area", "triangle_class", ".where",
        "zero", "zeros"
    ]),
    (3, Some(4), &[
        "claim_divisors", "compound_interest", "sample", ".within"
    ]),
    (3, Some(5), &[
        "claim"
    ]),
    (4, Some(4), &[
        "avg_rate", "histogram", "Integral", "sample_inference", "section_point", "Sigma", "sigma"
    ]),
];

/// What the evaluator does first, for the functions and methods that need it.
const FLAGS: &[(u16, &[&str])] = &[
    (CALCULUS, &[
        ".antiderivative", ".derivative", ".integral", ".where", "Equation", "Inequality", "abs", "acos", "asin", "asymptotes", "atan", "cos", "cot", "csc",
        "derivative", "exp", "integral", "limit", "ln", "log", "maximum", "minimum", "poly_anti",
        "poly_deriv", "pow", "root", "sec", "sigma", "sin", "solve", "solve_ineq", "sqrt", "tan", "zero", "zeros"
    ]),
    (ROUNDS, &[
        "round", "rounded", "significant"
    ]),
    (AS_WRITTEN, &[
        "coin", "cut", "pairing", "sides", "solid", "Tree"
    ]),
    (RECORD, &[
        ".at", "greatest", "Groups", "least", "sampling", "study", ".value"
    ]),
    (NUMBER_TEXT, &[
        "binomial", "ceil", "Complex", "degrees", "exp", "floor", "inDegrees", "ln", "log", "mod", "Point", "root",
        "sqrt", "Vector"
    ]),
    (NUMBER_TEXT_ON_NUMBER, &[
        ".add", ".cmp", ".div", ".eq", ".ge", ".gt", ".le", ".lt", ".mod", ".mul", ".pow", ".sub"
    ]),
    (TEXT_FIRST, &[
        "rounded", "significant"
    ]),
    (REAL, &[
        ".ceil", "ceil", ".floor", "floor", "round", "rounded", "significant"
    ]),
    (FUNCTION_FORM, &[
        ".abs", ".ceil", ".conj", ".floor", ".im", ".mod", ".re"
    ]),
    (LISTS, &[
        "contains", "endsWith", "filter", "flat", "join", "lastWord", "map", "positionOf", "positionOfLargest",
        "positionOfSmallest", "slice", "sort", "split", "startsWith"
    ]),
];

fn table() -> &'static HashMap<&'static str, Builtin> {
    static TABLE: OnceLock<HashMap<&'static str, Builtin>> = OnceLock::new();
    TABLE.get_or_init(|| {
        let mut table = HashMap::new();
        for (min, max, names) in ARITY {
            for name in *names {
                table.insert(*name, Builtin { min: *min, max: *max, flags: 0 });
            }
        }
        for (flag, names) in FLAGS {
            for name in *names {
                if let Some(b) = table.get_mut(name) {
                    b.flags |= flag;
                }
            }
        }
        table
    })
}

/// The function or method of this name, if the language has one.
pub(crate) fn builtin(name: &str) -> Option<Builtin> {
    table().get(name).copied()
}

/// Whether the function or method of this name does this first: no for a name the language does not have.
pub(crate) fn does(name: &str, flag: u16) -> bool {
    builtin(name).is_some_and(|b| b.has(flag))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_name_is_registered_once_and_each_flagged_name_is_a_function() {
        let mut seen = std::collections::HashSet::new();
        for (_, _, names) in ARITY {
            for name in *names {
                assert!(seen.insert(*name), "{name} is registered twice");
            }
        }
        for (_, names) in FLAGS {
            for name in *names {
                assert!(seen.contains(name), "{name} is flagged and not registered");
            }
        }
    }

    #[test]
    fn reads_the_values_a_function_takes_and_what_it_does_first() {
        assert_eq!(builtin("Point").map(|b| (b.min, b.max)), Some((1, Some(4))));
        assert_eq!(builtin("record").map(|b| (b.min, b.max)), Some((0, None)));
        assert_eq!(builtin(".add").map(|b| (b.min, b.max)), Some((2, Some(3))));
        assert!(does("contains", LISTS) && does("map", LISTS) && !does("sum", LISTS));
        assert!(does("sqrt", CALCULUS | NUMBER_TEXT) && does(".abs", FUNCTION_FORM));
        assert!(builtin("Math").is_none() && !does("Math", CALCULUS));
    }
}
