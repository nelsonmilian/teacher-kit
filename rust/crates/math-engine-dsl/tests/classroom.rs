//! Real DSL programs, including the methods a pack uses after creating a model.
use math_engine_dsl::run;
fn answer(src: &str, key: &str) {
    let value = run(src, None, None)
        .unwrap_or_else(|e| panic!("{src}: {e}"))
        .value;
    assert_eq!(value.format_as(None).unwrap(), key, "{src}");
}
fn reject(src: &str) {
    assert!(run(src, None, None).is_err(), "accepted {src}");
}

#[test]
fn classroom_networks() {
    let roads = r#"Network(["AB 4","BC 2","AC 5"])"#;
    answer(&format!("{roads}.tree().weight"), "6");
    answer(&format!("{roads}.shortest(\"A\",\"C\").length"), "5");
    answer(&format!("{roads}.colors()"), "3");
    answer(&format!("{roads}.degree(\"A\")"), "2");
    answer(&format!("{roads}.connected()"), "true");
    answer(r#"Network(["AB 1","BC 1","AC 1"]).tree().weight"#, "2");
    reject(r#"Network(["AB 1","BC 1","AC 1"]).tree().roads"#);
    answer(
        r#"Network(["AB 1","BC 1","AC 2"]).shortest("A","C").length"#,
        "2",
    );
    reject(r#"Network(["AB 1","BC 1","AC 2"]).shortest("A","C").path"#);
    reject(r#"Network(["AB 1","CD 1"]).tree().weight"#);
}

#[test]
fn classroom_schedule() {
    let jobs = r#"Schedule(["A 3", "B 2 A", "C 4 A", "D 1 B C", "E 2 D"])"#;
    answer(&format!("{jobs}.length()"), "10");
    answer(&format!("{jobs}.start(\"D\")"), "7");
    answer(&format!("{jobs}.slack(\"B\")"), "2");
    answer(&format!("{jobs}.critical()"), "A, C, D, E");
    reject(r#"Schedule(["A 3 B","B 1 A"]).length()"#);
    reject(r#"Schedule(["A 1","B 1"]).critical()"#);
}

#[test]
fn classroom_voting() {
    let votes = r#"Election(["12 ABC","8 BCA","5 CAB"])"#;
    answer(&format!("{votes}.plurality()"), "A");
    answer(&format!("{votes}.prefer(\"A\",\"B\")"), "17");
    answer(&format!("{votes}.first(\"B\")"), "8");
    answer(&format!("{votes}.majority()"), "13");
    answer(&format!("{votes}.runoff()"), "A");
    reject(r#"Election(["2 AB","2 BA"]).plurality()"#);
    reject(r#"Election(["2 AAB","1 BAC"]).borda()"#);
}

#[test]
fn classroom_space_and_shape() {
    answer(r#"sides("hexagon")"#, "6");
    answer(r#"polygon(5)"#, "pentagon");
    answer(r#"solid("cube").faces"#, "6");
    answer(r#"cut("cone","parallel")"#, "circle");
    answer("building([[2,1,1],[1,0,0]]).cubes", "5");
    answer("building([[2,1,1],[1,0,0]]).front", "2, 1, 1");
    answer("folds([[0,1,0],[1,1,1],[0,1,0],[0,1,0]])", "true");
    answer("folds([[1,1,1],[1,1,1]])", "false");
    answer(r#"nearest([[2,2,"A"],[8,2,"B"],[5,8,"C"]],[7,4])[2]"#, "B");
    answer("voronoi([[0,0],[4,0],[0,4],[4,4]]).vertices.length", "1");
    answer("voronoi([[2,2],[8,2],[5,8]]).vertices[0]", "5, 17/4");
    answer(
        r#"image([1,2],"reflect over the x-axis","translate 3, -2")"#,
        "(4, -4)",
    );
    reject("nearest([[0,0],[2,0]],[1,0])");
    reject("building([[0,-1]])");
}

#[test]
fn classroom_fractions_and_measures() {
    answer("Fraction(9,12)", "9/12");
    answer("Fraction(3,4).over(12)", "9/12");
    answer("Mixed(2,6,10)", "2 6/10");
    answer("Mixed(2,6,10).improper()", "26/10");
    answer(r#"coin("dime")"#, "10");
    answer(r#"Amount(41,"in").as("ft","in")"#, "3 ft 5 in");
    answer(r#"Amount(41,"in").to("ft")"#, "41/12");
    reject("Fraction(3,4).over(7)");
    reject(r#"Amount(2,"ft").to("min")"#);
}

#[test]
fn classroom_logic() {
    answer(
        r#"Logic("p -> q").contrapositive()"#,
        r"\lnot q \to \lnot p",
    );
    answer(r#"Logic("~(p & q)").equivalent("~p | ~q")"#, "true");
    answer(r#"Logic("p | ~p").always()"#, "true");
    answer(r#"inference(["p -> q","~q"],"~p")"#, "modus tollens");
    answer(r#"claim(P("x^2"),">=",P("x"),"real")"#, "sometimes");
    answer(r#"claim(P("x^2"),">=",0,"real")"#, "always");
    answer(r#"divides(2,P("n^2+n"),"whole")"#, "always");
    answer(r#"always("rhombus","square")"#, "sometimes");
    answer(r#"claim_divisors(24,3,5)"#, "sometimes");
    reject(r#"Logic("p ->").always()"#);
}

#[test]
fn classroom_tables() {
    answer("Data([2,4,10]).median()", "4");
    answer("Data([2,4,10]).range()", "8");
    answer("greatest([4,7,5])", "7");
    answer("Relation([[1,4],[2,5],[1,6]]).function()", "false");
    answer("Relation([[1,4],[2,5],[1,6]]).domain()", "1, 2");
    answer("Relation([[1,4],[2,5],[1,6]]).range()", "4, 5, 6");
    answer(
        r#"len(corners([[1,1,"<=",10],[1,2,"<=",14],[1,0,">=",0],[0,1,">=",0]]))"#,
        "4",
    );
    reject("Data([]).median()");
}

#[test]
fn a_sum_over_a_bottom_without_the_counting_letter_adds_its_tops() {
    // A Riemann sum: k²/n³ for k from 1 to n is (n + 1)(2n + 1)/(6n²), and far out it is the area, 1/3.
    answer(r#"limit(sigma(P("k")^2/P("n")^3,"k",1,P("n")),"inf")"#, "1/3");
    answer(r#"sigma(P("k")/P("n"),"k",1,4)"#, &run(r#"10/P("n")"#, None, None).unwrap().value.format_as(None).unwrap());
    let sum = run(r#"sigma((P("k")/P("n"))^2*(1/P("n")),"k",1,P("n"))"#, None, None).unwrap().value;
    let formula = run(r#"((P("n")+1)*(2*P("n")+1)).div(6*P("n")^2)"#, None, None).unwrap().value;
    assert_eq!(sum.format_as(None).unwrap(), formula.format_as(None).unwrap());
    // A letter under the line that is the counting letter is not added up this way.
    reject(r#"sigma(1/P("k"),"k",1,P("n"))"#);
}

#[test]
fn classroom_analysis() {
    answer("round(sin(17),3)", "73/250");
    answer("round(normal().below(1.23),4)", "8907/10000");
    answer(r#"round(integral(exp(P("x")^2),0,1),3)"#, "1463/1000");
    answer("limit(P(1,0,-1)/P(1,-1),1)", "2");
    answer(r#"poly_deriv(sin(P("x")))"#, r"\cos x");
    answer(r#"sigma((1/2)^P("k"),"k",0,"inf")"#, "2");
    answer("round(zeros(P(1,0,-3,1),-3,3),2)", "-47/25, 7/20, 153/100");
    reject("round(tan(90),2)");
    reject("round(integral(1/P(1,0),-1,1),2)");
}

#[test]
fn classroom_structured_answers() {
    let line = run("Line(Point(2,2),Point(6,0)).standard()", None, None)
        .unwrap()
        .value;
    for (text, ok) in [
        ("x + 2y = 6", true),
        ("y=3-x/2", true),
        ("2x + 4y = 12", true),
        ("x + 2y = 5", false),
    ] {
        assert_eq!(
            line.matches_answer(text, None, None).unwrap_or(false),
            ok,
            "{text}"
        );
    }
    let rays = run(r#"solve_ineq(P(1,0,-4),0,">")"#, None, None)
        .unwrap()
        .value;
    for (text, ok) in [
        ("x < -2 or x > 2", true),
        ("(-∞, -2) ∪ (2, ∞)", true),
        ("x <= -2 or x > 2", false),
        ("x > 2", false),
    ] {
        assert_eq!(
            rays.matches_answer(text, None, None).unwrap_or(false),
            ok,
            "{text}"
        );
    }
}

#[test]
fn fraction_units_and_shape_details() {
    for (src, expected) in [
        ("Fraction(-13,6).mixed()", "-2 1/6"),
        ("Mixed(-2,6,10).simplest().value()", "-13/5"),
        (
            r#"Amount(2,"ft",5,"in").add(Amount(1,"ft",10,"in"))"#,
            "4 ft 3 in",
        ),
        (r#"Amount(1,"día").to("minutes")"#, "1440"),
        (r#"Amount(1,"yr").to("meses")"#, "12"),
        ("Ratio(9,15).simplest()", "3:5"),
        ("Ratio(3,5).share(40)", "15, 25"),
        ("divide(38,7).remainder", "3"),
        ("divide(38,7)", "5 R 3"),
        (r#"polygon(5,"es")"#, "pentágono"),
        (r#"coin("pennies")"#, "1"),
        (r#"sides("rhombus")"#, "4"),
        (r#"solid("square pyramid").vertices"#, "5"),
        (r#"solid("cylinder").flat"#, "2"),
        (
            r#"cut("triangular prism","perpendicular","es")"#,
            "rectángulo",
        ),
    ] {
        answer(src, expected);
    }
    for src in [
        "Fraction(1,0)",
        "Mixed(1,-1,2)",
        "Ratio(0,0)",
        "divide(1,0)",
        "polygon(3/2)",
        r#"solid("cone").edges"#,
        r#"cut("pyramid","slanted")"#,
        r#"Amount(10,"ft").as("in","ft")"#,
    ] {
        reject(src);
    }
    let v = run("Fraction(9,12)", None, None).unwrap().value;
    assert!(v.matches_answer(r"\frac{9}{12}", None, None).unwrap());
    assert!(!v.matches_answer("3/4", None, None).unwrap());
}

#[test]
fn proof_not_sampling() {
    for (src, want) in [
        (r#"claim(P("n^2-n"),">=",0,"integer")"#, "always"),
        (r#"claim(P("n^2-n"),">=",0,"real")"#, "sometimes"),
        (r#"claim(P("n^2"),">",0,"positive")"#, "always"),
        (r#"claim(P("n^2"),">",0,"nonnegative")"#, "sometimes"),
        (r#"claim(P("(101x-3)^2"),">",0)"#, "sometimes"),
        (r#"claim(P("x^4+1"),"=",0)"#, "never"),
        (r#"claim(P("x^2-2"),"=",0,"real","es")"#, "a veces"),
        (r#"claim(P("x^2-2"),">=",0,[2,100])"#, "always"),
        (r#"claim(P("x^2-2"),"=",0,"even")"#, "never"),
        (r#"claim(P("x^2"),"=",0,"odd")"#, "never"),
        (r#"divides(3,P("x^3-x"))"#, "always"),
        (r#"divides(2,P("x"),"odd")"#, "never"),
        (r#"divides(2,P("x"),"even","es")"#, "siempre"),
        (r#"divides(7,49)"#, "true"),
        (r#"Logic("p | ~p").always()"#, "true"),
        (r#"follows(["p -> q","q"],"p")"#, "false"),
        (r#"follows(["p -> q","p"],"q")"#, "true"),
        (r#"always("square","rhombus")"#, "always"),
        (r#"always("square","triangle","es")"#, "nunca"),
    ] {
        answer(src, want);
    }
    for src in [
        r#"claim(P("x"),"&",0)"#,
        r#"claim(P("x"),">",0,[3,1])"#,
        r#"divides(0,2)"#,
        r#"claim_divisors(24,0,5)"#,
        r#"divides(3,P("x"),"real")"#,
        r#"Logic("p + q").table()"#,
    ] {
        reject(src);
    }
}

#[test]
fn classroom_descriptive_statistics() {
    for (src, want) in [
        ("Data([1,1,1,2,2,2,100]).outliers()", "100"),
        ("Data([1,2,3,4,5]).five()", "1, 3/2, 3, 9/2, 5"),
        (r#"Data([1,2,3,4,5]).five("inclusive")"#, "1, 2, 3, 4, 5"),
        ("Data(1,2,3,4).mad()", "1"),
        ("Data([2,2,7,7]).mode()", ""),
        (r#"Data(3,7,11).sd("sample")"#, "4"),
        ("Data([1,2,3]).line([2,4,6]).slope", "2"),
        ("Data([1,2,3]).line([3,5,7]).at(7)", "15"),
        ("Data([1,2,3]).r([6,4,2])", "-1"),
        ("Data([1,2,3]).count", "3"),
        ("Relation([[1,2],[2,2]]).oneToOne()", "false"),
        (
            r#"Relation([["1/2","blue"],[0.5,"green"]]).function()"#,
            "false",
        ),
        ("Relation([[1,2],[1,2]]).function()", "true"),
        (
            r#"greatest(corners([[1,1,"<=",10],[1,2,"<=",14],[1,0,">=",0],[0,1,">=",0]]),[3,4]).y"#,
            "4",
        ),
    ] {
        answer(src, want);
    }
    for src in [
        "Data(1).iqr()",
        r#"Data(1).variance("sample")"#,
        "Data([2,2]).line([1,4]).slope",
        "greatest([])",
        "Relation([]).function()",
        r#"greatest([Point(1,2),Point(2,1)],[1,1])"#,
    ] {
        reject(src);
    }
}

#[test]
fn more_than_one_variable() {
    for (src, key, foil) in [
        (r#"P("x+y")^2"#, "y^2+2yx+x²", "x^2+y^2"),
        (r#"P("x")*P("y")+P("y")*P("x")"#, "2xy", "2xY"),
        (r#"Equation(P("y"),2*P("x")+1)"#, "2x-y = -1", "x-2y=1"),
        (
            r#"Inequality(P("y"),"<=",2*P("x")+1)"#,
            "2x - y ≥ -1",
            "2x-y≤-1",
        ),
        (r#"Line(Point(3,1),Point(3,7))"#, "x=3", "y=3"),
        (r#"Line(Point(0,1),2)"#, "1+2x=y", "x=2y+1"),
        (r#"P("x^2-1").factored()"#, "(1+x)(x-1)", "x^2-1"),
        (r#"P("x^2-4x+4").factored()"#, "(x-2)^2", "(x-2)(x-2)"),
    ] {
        let v = run(src, None, None)
            .unwrap_or_else(|e| panic!("{src} {e}"))
            .value;
        assert!(
            v.matches_answer(key, None, None).unwrap_or(false),
            "{src} {v} vs {key}"
        );
        assert!(
            !v.matches_answer(foil, None, None).unwrap_or(false),
            "{src} accepted {foil}"
        );
    }
    reject("Line(Point(1,1),Point(1,1))");
    reject(r#"P("((a+b+c+d+e+f+g+h)^12)^15")"#);
}

#[test]
fn complete_solution_sets() {
    for (src, yes, no) in [
        (
            r#"solve_ineq(P("x^2-4"),0,"<=")"#,
            "-2 ≤ x ≤ 2",
            "-2 < x ≤ 2",
        ),
        (
            r#"solve_ineq(P("x^2-4"),0,">=")"#,
            "[2,∞) ∪ (-∞,-2]",
            "(-∞,-2] ∪ (2,∞)",
        ),
        (r#"solve_ineq(P("x^2"),0,">")"#, "(-∞,0) ∪ (0,∞)", "(-∞,∞)"),
        (r#"solve_ineq(P("x^2"),0,"<=")"#, "{0}", "∅"),
        (r#"solve_ineq(P("x^2+1"),0,"<=")"#, "∅", "{0}"),
        (
            r#"solve_ineq(P("x^3-x"),0,">")"#,
            "(-1,0) ∪ (1,∞)",
            "(-1,1)",
        ),
        (
            r#"solve_ineq(P("x^2-2"),0,">")"#,
            r"(-\infty,-\sqrt{2}) \cup (\sqrt{2},\infty)",
            "(-∞,-1.41) ∪ (1.41,∞)",
        ),
    ] {
        let v = run(src, None, None)
            .unwrap_or_else(|e| panic!("{src}: {e}"))
            .value;
        assert!(
            v.matches_answer(yes, None, None).unwrap_or(false),
            "{src}: {v} vs {yes}"
        );
        assert!(
            !v.matches_answer(no, None, None).unwrap_or(false),
            "{src}: {v} accepted {no}"
        );
    }
}

#[test]
fn probabilities_require_the_requested_precision() {
    for (src, want) in [
        ("round(normal().between(-1,1),4)", "6827/10000"),
        ("round(normal(100,15).above(115),4)", "1587/10000"),
        ("round(normal().cutoff(0.975),3)", "49/25"),
        ("round(tDist(10).below(2),4)", "9633/10000"),
        ("round(tDist(10).cutoff(0.975),3)", "557/250"),
        ("round(chiSquare(2).below(2),5)", "15803/25000"),
        ("round(fDist(5,10).above(2),5)", "16419/100000"),
        ("binomial(5,1/2).exactly(2)", "5/16"),
        ("binomial(5,1/2).atMost(2)", "1/2"),
        ("binomial(5,1/2).between(2,3)", "5/8"),
        ("binomial(5,1/2).atLeast(1)", "31/32"),
        ("binomial(5,1/2).variance()", "5/4"),
        ("round(cos(37),6)", "199659/250000"),
        ("round(sin(-17),3)", "-73/250"),
        ("round(sin(17)^2+cos(17)^2,5)", "1"),
    ] {
        answer(src, want);
    }
    for src in [
        "sin(17)",
        "normal().below(1)",
        "round(normal(0,-1).below(0),3)",
        "round(tDist(0).below(4),3)",
        "round(normal().cutoff(0),2)",
        "round(fDist(2,3).beyond(2),2)",
        "round(tan(270),3)",
        "binomial(2,2).mean()",
    ] {
        reject(src);
    }
}

#[test]
fn calculus_and_root_boundaries() {
    for (src, want) in [
        (r#"poly_deriv(cos(P("t")))"#, r"-\sin t"),
        (r#"poly_deriv(sin(3*P("x")))"#, r"3\cos(3x)"),
        (r#"limit(sin(P("x"))/P("x"),0)"#, "1"),
        (r#"limit((P("x")^2-4)/(P("x")-2),2)"#, "4"),
        (r#"limit((2*P("x")+1)/(3*P("x")-1),"inf")"#, "2/3"),
        (r#"integral(3*P("x")^2-4*P("x")+5,1,3)"#, "20"),
        (r#"integral(sin(P("x")),0,PI)"#, "2"),
        (r#"round(integral(1/(P("x")^2+1),0,1),6)"#, "392699/500000"),
        (r#"sigma(P("k")^2,"k",1,10)"#, "385"),
        (r#"sigma(3*(1/2)^P("k"),"k",1,"inf")"#, "3"),
        (r#"round(zeros(P("(x-1)^2*(x+2)"),-3,3),3)"#, "-2, 1"),
        (r#"round(zeros(P("x^2-4"),-2,2),2)"#, "-2, 2"),
        (r#"round(zeros(P("x^2-2"),0,2),3)"#, "707/500"),
        (r#"round(zero(P("x^2-2"),0,2),3)"#, "707/500"),
        (r#"round(zeros(P("100x-25"),-2,2),1)"#, "3/10"),
    ] {
        answer(src, want);
    }
    for src in [
        r#"sigma(2^P("k"),"k",0,"inf")"#,
        r#"sigma(P("k"),"m",0,4)"#,
        r#"round(zero(P("x^2-2"),-2,2),3)"#,
        r#"round(zeros(P(0),-1,1),2)"#,
        r#"round(integral(1/(3*P("x")-1),0,1),3)"#,
        r#"round(integral((P("x")^2-1)/(P("x")-1),0,2),3)"#,
        r#"round(integral(ln(P("x")),-1,1),2)"#,
    ] {
        reject(src);
    }
}

#[test]
fn number_words_and_positions() {
    for (src, want) in [
        ("ordinal(1+2)", "third"),
        ("ordinal(25)", "twenty-fifth"),
        (r#"ordinal(3,"es")"#, "tercero"),
        ("words(325)", "three hundred twenty-five"),
        (r#"number("three hundred twenty-five")"#, "325"),
        (r#"number("dos mil tres")"#, "2003"),
        ("roman(49)", "XLIX"),
        (r#"roman("MCMXC")"#, "1990"),
    ] {
        answer(src, want);
    }
    for src in [
        "ordinal(0)",
        r#"ordinal(100,"es")"#,
        "roman(4000)",
        r#"roman("IC")"#,
    ] {
        reject(src);
    }
}

#[test]
fn clocks_patterns_and_regular_names() {
    for (src, want) in [
        (r#"Shape("hexagon").symmetry"#, "6"),
        (r#"Shape("triángulo").sides"#, "3"),
        (r#"Time("4:40 p.m.").until("5:15 p.m.")"#, "35"),
        (r#"Time(11,35,"a.m.").add(95)"#, "1:10 p.m."),
        (r#"Time("11:45 pm").add(1,"hr").as("24")"#, "0:45"),
        (r#"Time("12:15").sub(30)"#, "11:45"),
        (r#"Time("23:15").as("12").half"#, "p.m."),
        (r#"Pattern(["red","blue","red","blue","?"]).missing"#, "red"),
        (r#"Pattern([2,3,2,3]).at(8)"#, "3"),
        (r#"Pattern([2,3,2,3,2,4]).mistake"#, "6"),
        (r#"Pattern([2,3,2,3,2,4]).belongs"#, "3"),
    ] {
        answer(src, want);
    }
    for src in [
        r#"Time("12:31").until("1:00 pm")"#,
        r#"Time("23:70")"#,
        r#"Time("9:30").add(4,"ft")"#,
        "Pattern([1,2,3]).period",
        "Pattern([1,2,1,2]).at(0)",
        r#"Pattern(["?","a","b","?","a","b"]).period"#,
    ] {
        reject(src);
    }
}

#[test]
fn intervals_for_rounding_and_divisor_lists() {
    for (src, want) in [
        ("rounded(2550,100)", "2600"),
        ("rounded(-3.125,0.25)", "-13/4"),
        (r#"rounded(-3.125,0.25,"up")"#, "-3"),
        (r#"rounded(-3.125,0.25,"down")"#, "-13/4"),
        ("rounded(sqrt(2),0.01)", "141/100"),
        ("rounded(sin(17),0.001)", "73/250"),
        ("divisors(24)", "1, 2, 3, 4, 6, 8, 12, 24"),
        (r#"divisors(24,"small")"#, "1, 2, 3, 4"),
        (r#"divisors(36,"small")"#, "1, 2, 3, 4, 6"),
    ] {
        answer(src, want);
    }
    for src in [
        "rounded(1,0)",
        "rounded(1,-1)",
        "divisors(0)",
        r#"divisors(-2,"small")"#,
    ] {
        reject(src);
    }
}

#[test]
fn higher_dimensional_coordinates() {
    answer("dot(Vector(1,-2,3),Vector(4,5,6))", "12");
    answer("cross(Vector(1,2,3),Vector(4,5,6))", "<-3, 6, -3>");
    answer("Vector(1,2,3).cross(Vector(4,5,6)).z", "-3");
    answer("dist(Point(0,0,0),Point(2,3,6))", "7");
    answer("Point(0,1,3).midpoint(Point(2,2,3))", "(1, 3/2, 3)");
    answer("Vector(2,3,6).length()", "7");
    answer("Vector(3,4).length()", "5");
    answer("(3*Vector(1,2,3)-Vector(2,0,4)).dot(Vector(-1,2,0))", "11");
    answer("Point(1,2,3,4).add(Point(4,3,2,1))", "(5, 5, 5, 5)");
    answer("Vector(3,4).cross(Vector(2,3))", "1");
    for input in [
        "Vector(1)",
        "Point(1,2,3,4,5)",
        "cross(Vector(1,2,3,4),Vector(1,2,3,4))",
        "dot(Vector(1,2),Vector(1,2,3))",
        "Point(0,1,2).cross(Point(2,3,4))",
        "Vector(1,2,3).distance(Vector(1,2))",
        "Point(1,2,3)+Vector(1,2,3)",
    ] {
        reject(input);
    }
}

#[test]
fn matrix_entries_and_rank() {
    answer("Matrix([[3,2],[5,7]])[0][1]", "2");
    answer("Matrix([[3,2],[5,7]]).entry(2,1)", "5");
    answer(
        "Matrix([[1,2],[3,4]]).mul(Matrix([[5,6],[7,8]])).entry(1,1)",
        "19",
    );
    answer(
        "Matrix([[1,1,10],[2,2,20]]).solutionType()",
        "infinitely many",
    );
    answer("Matrix([[1,1,10],[2,2,21]]).solutionType()", "none");
    answer("Matrix([[0,1,7],[1,1,10]]).solutionType()", "one");
    answer(
        "Matrix([[0,1,7],[0,2,14],[0,0,0]]).solutionType()",
        "infinitely many",
    );
    answer("Matrix([[0,1,7],[0,2,14],[0,0,1]]).rank()", "2");
    answer("Matrix([[2,2],[3,4]]).inverse().entry(2,1)", "-3/2");
    for src in [
        "Matrix([[1]]).entry(1,0)",
        "Matrix([[1]]).entry(2,1)",
        "Matrix([[1,2]]).entry(1/2,1)",
        "Matrix([[1]]).solutionType()",
        "Matrix([[1]])[1]",
    ] {
        reject(src);
    }
}

#[test]
fn roots_with_sign_and_domain_checks() {
    for (input, key) in [
        (r#"solve(abs(P("x-2"))-3)"#, "-1, 5"),
        (r#"solve(abs(P("x-2"))+3)"#, "∅"),
        (r#"solve(sqrt(P("x+2"))-P("x"))"#, "2"),
        (r#"solve(P("x")-sqrt(P("x+2")))"#, "2"),
        (r#"solve(sqrt(P("x+2"))+1)"#, "∅"),
        (r#"solve(P("x^2-4")/P("x-2"))"#, "-2"),
        (r#"solve(P("x^2-1")/P("x-1")-2)"#, "∅"),
        (r#"solve(1/P("x")-3)"#, "1/3"),
        (r#"solve(1/(1/P("x")))"#, "∅"),
        (r#"solve(P("x^2-1")/P("x-1")-4)"#, "3"),
        (
            r#"rational(P(2),P("x-1"))+rational(P(3),P("x-1"))"#,
            r"\frac{5}{x - 1}",
        ),
        (r#"rational(P("120+4x"),P("x")).at(30)"#, "8"),
        (r#"P("x^2-6x+5").vertex()"#, "(3, -4)"),
        (r#"holes(P("x^2-1"),P("x-1"))"#, "(1, 2)"),
        (r#"holes(P("x-1"),P("x^2-2x+1"))"#, "∅"),
        (r#"asymptotes(P("2x+1")/P("x-3"))"#, "x = 3, y = 2"),
        (r#"asymptotes(P("x^2+1")/P("x-1"))"#, "x = 1, y = x + 1"),
        (r#"nthTerm([5,8,11,14])"#, "3n + 2"),
        (r#"nthTerm([2,10,30,68,130])"#, "n^3 + n"),
        (r#"nthTerm([0,1,4,9],0)"#, "n^2"),
        (r#"nthTerm([5,10,20,40]).at(5)"#, "80"),
    ] {
        answer(input, key);
    }
    for s in [
        r#"nthTerm([1,2])"#,
        r#"nthTerm([1,3,9,37])"#,
        r#"rational(P("x-1"),P("x-1")).at(1)"#,
        r#"rational(P(2),P(0))"#,
        r#"P("x").vertex()"#,
        r#"solve(P("x")/P("x")-1)"#,
        r#"solve(sqrt(P("x"))-P("y"))"#,
    ] {
        reject(s);
    }
    answer(r#"solve(sin(P("x"))-1)"#, "π/2 + 2πk");
}

#[test]
fn polynomial_methods_and_named_data() {
    for (expr, key) in [
        (r#"P("3x^2y + 2xy^4").degree()"#, "5"),
        (r#"P("3x^2y + 2xy^4").degree("x")"#, "2"),
        (r#"P("4x^3-2x+7").name("es")"#, "trinomio cúbico"),
        (r#"P("4x^3-2x+7").termCount()"#, "3"),
        (r#"P("4x^3-2x+7").constant()"#, "7"),
        (r#"P("4x^3-2x+7").leading()"#, "4"),
        (r#"P("x^3-x-1").remainder(P("x-2"))"#, "5"),
        (r#"P("x^3-x-1").quotient(P("x-2"))"#, "x^2 + 2x + 3"),
        (r#"P("x^3-x-1").div(P("x-2")).at(3)"#, "23"),
        (r#"P("5x+2")/5"#, "x + 2/5"),
    ] {
        answer(expr, key)
    }
    let data =
        serde_json::json!({"values":{"a":1,"b":0},"scores":{"Ann":2,"Tim":3},"xy":{"x":2,"y":3}});
    for (expr, key) in [
        (r#"Logic("a and b").value(given.values)"#, "false"),
        (r#"greatest(given.scores)"#, "Tim"),
        (r#"P("x^2y+2x").at(given.xy)"#, "16"),
    ] {
        assert_eq!(run(expr, None, Some(&data)).unwrap().value.to_string(), key)
    }
    for expr in [
        r#"P("x").degree("xx")"#,
        r#"Network(["AB 2"]).degree()"#,
        r#"P("x").quotient(P(0))"#,
        r#"P("x").remainder(P("y"))"#,
    ] {
        reject(expr);
    }
}

#[test]
fn finite_set_operations_and_truth_table_text() {
    for (src, key) in [
        ("SetOf([1,1,2]).size", "2"),
        ("SetOf([1,2,3]).subsets().size", "8"),
        ("SetOf([]).subsets().size", "1"),
        ("SetOf([1/2,3]).has(0.5)", "true"),
        ("SetOf([1,2]).union([2,3]).size", "3"),
        ("SetOf([1,2]).minus([2,3]).list()", "1"),
        ("SetOf([1,2,3]).intersect([2,3,4]).list()", "2, 3"),
    ] {
        answer(src, key)
    }
    for expr in [
        "SetOf(range(0,11)).subsets()",
        "SetOf([1]).intersect(1)",
        "SetOf([1]).size()",
    ] {
        reject(expr)
    }
    let table = run(r#"Logic("p and q").table()"#, None, None)
        .unwrap()
        .value;
    let form = Some(math_engine_core::ShowAs::Text);
    assert!(table.matches_answer("T, F, F, F", form, None).unwrap());
    assert!(!table.matches_answer("T, T, T, F", form, None).unwrap());
}

#[test]
fn allocation_models() {
    for (expr, key) in [
        ("packed([7,6,5,4,4,3,2,2],10).length", "4"),
        (r#"packed([4,3,6,7],10,"best decreasing")[0]"#, "7, 3"),
        (r#"packed([4,3,6,7],10,"next").length"#, "3"),
        (r#"apportion([3200,1800,5000],10,"hamilton")"#, "3, 2, 5"),
        (r#"apportion([50,50],4,"adams")"#, "2, 2"),
        (r#"apportion([50,50],4,"huntington-hill")"#, "2, 2"),
        (r#"apportion([50,50],4,"webster")"#, "2, 2"),
        (r#"apportion([50,50],4,"jefferson")"#, "2, 2"),
        (r#"power([4,3,2],6,"banzhaf")"#, "3/5, 1/5, 1/5"),
        (r#"power([4,3,2],6,"shapley")"#, "2/3, 1/6, 1/6"),
        (r#"bricks([["?"],["",""],[3,5,4]])[0][0]"#, "17"),
        (r#"bricks([[17],[8,"?"],["?",5,"?"]])[2]"#, "3, 5, 4"),
        (r#"sampling(record("groups","each"))"#, "stratified sample"),
        (r#"study(record("assigned",true))"#, "experiment"),
        (r#"study(record("asked",true),"es")"#, "encuesta"),
    ] {
        answer(expr, key)
    }
    for expr in [
        r#"packed([1,11],10)"#,
        r#"packed([1,2],3,"random")"#,
        r#"apportion([2,2],3,"hamilton")"#,
        r#"apportion([1,1],3,"webster")"#,
        r#"apportion([1,1],1,"adams")"#,
        r#"power([1,1],3,"shapley")"#,
        r#"power([-1,1],1,"banzhaf")"#,
        r#"power([1,1],0,"banzhaf")"#,
        r#"bricks([[5],[3,3]])"#,
        r#"bricks([["?"],["?",1]])"#,
        r#"bricks([["?"],[2]])"#,
        r#"sampling(record())"#,
        r#"study(record("fake",true))"#,
        r#"study(record("assigned","false"))"#,
        r#"record("x",1,"x",2)"#,
    ] {
        reject(expr)
    }
}

#[test]
fn calculus_sides_partial_derivatives_and_global_extrema() {
    for (expr, key) in [
        (r#"limit(1/P("x-3"),3,"-")"#, "-∞"),
        (r#"limit(1/P("x-3"),3,"right")"#, "∞"),
        (r#"limit(-1/P("x-3")^2,3)"#, "-∞"),
        (r#"limit(1/P("x-3"),3)"#, "does not exist"),
        (r#"limit(P("x-3")/P("x-3")^3,3)"#, "∞"),
        (r#"limit(P("x^3-3x"),"-inf")"#, "-∞"),
        (r#"limit(P("-x^2"),"-inf")"#, "-∞"),
        (r#"limit(42,"inf")"#, "42"),
        (r#"limit((1-cos(P("x")))/P("x")^2,0)"#, "1/2"),
        (r#"P("3x^2y-5y").derivative("y")"#, "3x^2 - 5"),
        (r#"P("3x^2y-5y").derivative("x")"#, "6xy"),
        (r#"P("x^2-4").derivative("z")"#, "0"),
        (r#"derivative(P("x")^P("x"),1)"#, "1"),
        (r#"maximum(P("x^3-3x"),-2,3).value"#, "18"),
        (r#"maximum(P("x^3-3x"),-2,3).at"#, "3"),
        (r#"minimum(P("x^2-4x+9"),0,4).value"#, "5"),
        (r#"minimum(P("x^2-4x+9"),0,4).at"#, "2"),
        (r#"maximum(P("x^2"),-2,2).value"#, "4"),
        (r#"minimum(1/(P("x")^2+1),0,2).value"#, "1/5"),
    ] {
        answer(expr, key)
    }
    for expr in [
        r#"limit(1/P("x"),0,"bogus")"#,
        r#"limit(P("x"),"inf","+")"#,
        r#"maximum(P("x"),4,1).value"#,
        r#"minimum(1/P("x"),-2,3).value"#,
        r#"maximum(P("x^2"),-2,2).at"#,
        r#"minimum(P(7),0,1).at"#,
        r#"derivative(P("x")^P("x"),-1)"#,
        r#"minimum(P("x-1")/P("x-1"),0,2).value"#,
    ] {
        reject(expr);
    }
}

#[test]
fn select_roots_by_value_without_assuming_set_order() {
    answer(
        r#"let r = solve(P("x^2-6x+5")); greatest(r) - least(r)"#,
        "4",
    );
    answer("least(SetOf(5, 2, 3))", "2");
    reject("greatest(SetOf())");
}

#[test]
fn calendar_and_significant_figures() {
    for (src, want) in [
        (r#"weekday("2000-02-29")"#, "Tuesday"),
        (r#"weekday("2027-03", 12)"#, "Friday"),
        (r#"weekday([31, "Wednesday"], 31)"#, "Friday"),
        ("significant(299792458, 2)", "300000000"),
        ("significant(-125, 2)", "-130"),
        ("significant(1/300, 2)", "33/10000"),
        ("significant(-1234, 2, \"down\")", "-1300"),
        ("significant(0, 4)", "0"),
        ("significant(sqrt(2), 3)", "141/100"),
        ("scientific(7250000).power", "6"),
        ("scientific(-0.00375).mantissa", "-15/4"),
    ] {
        answer(src, want)
    }
    for src in [
        r#"weekday("1900-02-29")"#,
        r#"weekday("2023-2", 29)"#,
        r#"weekday([30,"May"],1)"#,
        "significant(1,0)",
        "significant(1,41)",
        r#"significant(1,2,"far")"#,
    ] {
        reject(src)
    }
}

#[test]
fn machines_and_pairing() {
    for (src, want) in [
        (r#"Machine(["× 3", "+ 2"]).out(4)"#, "14"),
        (r#"Machine(["× 3", "+ 2"]).in(14)"#, "4"),
        (r#"Machine("- 1", "^ 2").out(P("x"))"#, "x^2 - 2x + 1"),
        (r#"Machine(["÷ 3", "− 1/2"]).out(4)"#, "5/6"),
        (r#"pairing([["2(x+3)", "x+x"], ["2x", "2x+6"]])"#, "2, 1"),
        (
            r#"pairing([["50%", "3 × 7", "5/2"], ["2.5", "1/2", 21]])"#,
            "2, 3, 1",
        ),
    ] {
        answer(src, want)
    }
    for src in [
        r#"Machine(["× 0"]).in(9)"#,
        r#"Machine(["/0"]).out(0)"#,
        r#"Machine("^2").in(1)"#,
        r#"Machine("^7").out(1)"#,
        r#"pairing([["1"], ["2"]])"#,
        r#"pairing([["1/2"], ["0.5","50%"]])"#,
    ] {
        reject(src)
    }
}

#[test]
fn exact_tree_paths_prefixes_and_figure_records() {
    let branches = r#"let b=[record("to","R","p",3/5),record("to","B","p",2/5)]; let t=Tree([record("to","R","p",3/5,"then",b),record("to","B","p",2/5,"then",b)]);"#;
    for (src, want) in [
        (r#"t.chance("R","B")"#, "6/25"),
        (r#"t.chance(["B"])"#, "2/5"),
        ("t.leaves", "4"),
        ("t.paths()[3].chance", "4/25"),
        ("t.paths()[1].path[0]", "R"),
    ] {
        answer(&format!("{branches}{src}"), want)
    }
    reject(&format!("{branches} t.chance(\"G\")"));
    reject(r#"Tree([record("to","A","p",2)]).chance("A")"#);
    reject(r#"Tree([record("to","A","p",1/3),record("to","B","p",1/3)]).leaves"#);
    let figure = serde_json::json!({"tree":[{"to":{"en":"yes"},"p":"25%"},{"to":"no","p":"3/4"}]});
    let out = run(r#"Tree(figure.tree).chance("yes")"#, Some(&figure), None).unwrap();
    assert_eq!(out.value.to_string(), "1/4");
    answer(r#"Tree([record("to","A"),record("to","B")]).leaves"#, "2");
    reject(r#"Tree([record("to","A")]).chance("A")"#);
}

#[test]
fn nested_collections_and_intermediate_models_are_bounded() {
    reject("[Data([1,2,3])]");
    reject(r#"record("field",1)"#);
    let mut src = String::from("let a0 = [1];");
    for i in 1..=17 {
        src.push_str(&format!("let a{i} = [a{p}, a{p}];", p = i - 1));
    }
    reject(&(src + "a17.length"));
}

fn key_variants(src: &str, yes: &[&str], no: &[&str]) {
    let v = run(src, None, None)
        .unwrap_or_else(|e| panic!("{src}: {e}"))
        .value;
    for s in yes {
        assert!(
            v.matches_answer(s, None, None).unwrap_or(false),
            "{src} should accept {s}, got {v}"
        )
    }
    for s in no {
        assert!(
            !v.matches_answer(s, None, None).unwrap_or(false),
            "{src} accepted {s}"
        )
    }
}

#[test]
fn general_trigonometric_solutions() {
    key_variants(
        "asin.all(1/2)",
        &[
            "π/6+2πk, 5π/6+2πk",
            r"x=\frac{5\pi}{6}+2n\pi, x=2n\pi+\frac{\pi}{6}",
        ],
        &["π/6+2πk", "π/6+πk", "π/6,5π/6", "π/6+2πk,5π/6+2πk^2"],
    );
    key_variants(
        "acos.all(0)",
        &["π/2+πk", "-π/2+πn", "π/2+2πk,3π/2+2πk"],
        &["90°+180°k", "kπ", "π/2+2πk"],
    );
    key_variants(
        "atan.all(1).inDegrees()",
        &["45°+180°n", "225°+180°k"],
        &["45+180n", "45°+360°n"],
    );
    key_variants(
        "Every(PI/6,2*PI).and(Every(5*PI/6,2*PI)).div(2)",
        &["π/12+πk,5π/12+πk"],
        &["π/12+2πk,5π/12+2πk"],
    );
    key_variants("acos.all(1/2)", &["±π/3+2πn"], &["±π/3+πn"]);
    answer("asin.all(0).inDegrees().within(-180,360)", "-180, 0, 180");
    answer(r#"Every(1,2).within(-1,5,"(]")"#, "1, 3, 5");
    answer("asin.all(1/2).inDegrees().within(0,360)", "30, 150");
    answer("degrees(180)/PI", "1");
    answer("inDegrees(PI/2)", "90");
    for s in [
        "Every(0,0)",
        "Every(1,2).within(0,9999)",
        "asin.all(1).div(0)",
        "Every(PI,2)",
    ] {
        reject(s)
    }
}

#[test]
fn piecewise_functions_and_indefinite_integrals() {
    let f = r#"Piecewise([P("x+1"),P("x").where("<",2)], [5,P("x").where(">=",2)])"#;
    answer(&format!("{f}.at(2)"), "5");
    answer(&format!("{f}.at(-4)"), "-3");
    key_variants(
        f,
        &[
            "x+1 if x<2; 5 if x>=2",
            "5 if 2<=x; 1+x if x<2",
            r"\begin{cases}x+1&x<2\\5&x\ge 2\end{cases}",
        ],
        &["x+1 if x<=2; 5 if x>2", "5 if x<2; x+1 if x>=2"],
    );
    answer(
        r#"Piecewise([P("x^2"),Interval(0,3,"[)")],[1,Interval(3,4,"[]")]).at(2)"#,
        "4",
    );
    reject(r#"Piecewise([1,Interval(0,3,"[]")],[2,Interval(3,4,"[]")]).at(1)"#);
    reject(r#"Piecewise([1,Interval(0,3,"[)")],[2,Interval(3,4,"[]")]).at(5)"#);
    key_variants(
        r#"P("3x^2").integral()"#,
        &["x^3+C", "k + x³"],
        &["x^3", "x^3+x", "x^3+3", "x^3+2C"],
    );
    key_variants(
        r#"cos(P("x")).integral()"#,
        &["sin(x)+C", r"\sin x+K"],
        &["sin(x)", "cos(x)+C"],
    );
    reject(r#"P("x").integral(2)"#);
}

#[test]
fn groups_and_ordered_answers() {
    key_variants(
        r#"Groups(record("even",[2,4],"odd",[1,3]))"#,
        &["even: 4, 2; odd: 1, 3", "Odd: 3,1; even: 2,4"],
        &["even: 2,3; odd: 1,4", "odd: 2,4; even: 1,3"],
    );
    key_variants(
        "Groups([[1,2],[3,4]])",
        &["1,2; 4,3", "{1,2}, {3,4}"],
        &["1,3; 2,4"],
    );
    key_variants("AnyOrder([1,1,2])", &["2,1,1"], &["1,2", "1,2,2"]);
    key_variants("Ordered([3,2,1])", &["3,2,1"], &["1,2,3"]);
}

#[test]
fn grouped_radical_numerators_keep_fraction_reduction() {
    key_variants(
        r#"greatest(solve(P("-4x^2+4x+12")))"#,
        &["(1+√13)/2", r"\frac{1+\sqrt{13}}{2}"],
        &["(1-√13)/2", "(2+2√13)/4", "(1+√13)/0", "(1+√13)/2+0"],
    );
}

#[test]
fn complete_factors_and_grouped_rational_forms() {
    key_variants(
        r#"P("x^4+5x^2+4").factored()"#,
        &["(x^2+4)(x^2+1)"],
        &["x^4+5x^2+4", "(x^2+2)^2"],
    );
    key_variants(
        r#"P("2x^4+4x^2+2").factored()"#,
        &["2(x^2+1)^2"],
        &["2(x^4+2x^2+1)", "2(x^2+1)(x^2+1)"],
    );
    key_variants(
        r#"P("x^3+x+1").factored()"#,
        &["x^3+x+1"],
        &["(x+1)(x^2+1)"],
    );
    key_variants(
        r#"rational(P("x+1"),P("x-1"))"#,
        &["(x+1)/(x-1)", r"\frac{x+1}{x-1}"],
        &["(x)+(1)/(x-1)", "(x+1)/(x)-(1)", "x+1/x-1"],
    );
    key_variants(
        r#"P("x^2-1").factored()"#,
        &["(x-1)(1+x)"],
        &["(x-1+1-1)(1+x)", "2*(x-1)*(x+1)/2"],
    );
}

#[test]
fn multivariable_factors_are_verified_against_the_expansion() {
    key_variants(
        r#"P("12x^2y+18xy^2").factored()"#,
        &["6xy(2x+3y)", "(3y+2x)*6xy"],
        &["3xy(4x+6y)", "12x^2y+18xy^2"],
    );
    key_variants(
        r#"P("x^2-y^2").factored()"#,
        &["(x-y)(x+y)"],
        &["x^2-y^2", "(x+y)^2"],
    );
    key_variants(
        r#"P("x^2+2xy+y^2").factored()"#,
        &["(x+y)^2"],
        &["(x-y)^2", "(x+y)(x+y)"],
    );
    key_variants(
        r#"P("2x^2-8").factored("gcf")"#,
        &["2(x^2-4)"],
        &["2(x+2)(x-2)"],
    );
}

#[test]
fn polynomial_features_and_lines() {
    for (src, want) in [
        (r#"P("4x^3-9").coef(3)"#, "4"),
        (r#"P("4x^3-9").coef(2)"#, "0"),
        (r#"P("4x^3-9").coef(7)"#, "0"),
        (r#"P("(x-2)^3*(x+1)").multiplicity(2)"#, "3"),
        (r#"P("(x^2-2)^2").multiplicity(sqrt(2))"#, "2"),
        (r#"P("x^2+1").multiplicity(I)"#, "1"),
        (r#"P("x^3-3x").turningPoints()"#, "(-1, 2), (1, -2)"),
        (r#"P("x^3-3x").maxima()"#, "(-1, 2)"),
        (r#"P("x^3-3x").minima()"#, "(1, -2)"),
        (r#"P("x^3").turningPoints().length"#, "0"),
        (r#"P("x^3").inflections()"#, "(0, 0)"),
        (r#"P("x^6").inflections().length"#, "0"),
        (r#"P("x^6").minima()"#, "(0, 0)"),
        (r#"rational(P("x^2-1"),P("x^2-x")).top()"#, "x + 1"),
        (r#"rational(P("x^2-1"),P("x^2-x")).bottom()"#, "x"),
        (
            r#"Equation(P("2x+3y"),12).meets(Equation(P("x-y"),1))"#,
            "(3, 2)",
        ),
        (r#"Equation(P("2x+3y"),12).solvedFor("y").right.at(3)"#, "2"),
    ] {
        answer(src, want)
    }
    for src in [
        r#"P("0").multiplicity(1)"#,
        r#"P("x").coef(-2)"#,
        r#"P("x+y").coef(1)"#,
        r#"Equation(P("2x+3y"),12).meets(Equation(P("2x+3y"),1))"#,
        r#"Equation(P("x^2+x+y"),2).solvedFor("x")"#,
    ] {
        reject(src)
    }
}

#[test]
fn method_syntax_preserves_exact_values() {
    for (src, want) in [
        ("area([Point(0,0),Point(4,0),Point(4,3)])", "6"),
        ("area(Point(0,0),Point(4,0),Point(4,3))", "6"),
        ("pow(8,1/3)", "2"),
        ("F(1,2).eq(1/2)", "true"),
        ("F(7,2).floor()", "3"),
        ("F(7,2).ceil()", "4"),
        ("F(-5).abs()", "5"),
        ("F(5).isWhole()", "true"),
        ("F(17).mod(5)", "2"),
        ("sqrt(2).gt(7/5)", "true"),
        ("(-sqrt(2)).sign()", "-1"),
        ("Complex(3,4).abs()", "5"),
        ("Complex(1,2).conj().im()", "-2"),
        ("inDegrees(Complex(-1,-1).arg())", "-135"),
        ("inDegrees(I.arg())", "90"),
        ("inDegrees((-3).arg())", "180"),
    ] {
        answer(src, want)
    }
    for src in [
        "F(0).arg()",
        "area([Point(0,0)])",
        "F(1).eq()",
        "F(1).mod(0)",
    ] {
        reject(src)
    }
}

#[test]
fn intersection_union_and_excluded_values() {
    key_variants(
        r#"P("x").where(">",-3).and(P("x").where("<=",3)).except(0)"#,
        &["(-3,0) ∪ (0,3]", "0 < x ≤ 3 or -3 < x < 0"],
        &["[-3,0) ∪ (0,3]", "(-3,3]"],
    );
    key_variants(
        r#"Interval(0,1,"[)").or(Interval(1,2,"[]"))"#,
        &["[0,2]"],
        &["(0,2]"],
    );
    key_variants(
        r#"Interval(0,1,"[)").or(Interval(1,2,"(]"))"#,
        &["[0,1) ∪ (1,2]"],
        &["[0,2]"],
    );
    key_variants(
        r#"Interval(0,1,"[]").and(Interval(1,2,"[]"))"#,
        &["{1}"],
        &["∅"],
    );
    answer(r#"Interval(0,3,"[]").except([1,2]).has(1)"#, "false");
    answer(r#"P("x^2").where("<=",2).has(sqrt(2))"#, "true");
    reject(r#"P("x").where("<",1).and(P("y").where(">",0))"#);
}

#[test]
fn exact_methods_include_roots_and_interval_endpoints() {
    answer("root(2)^2", "2");
    answer("Interval(-root(2),root(2)).has(1)", "true");
    answer("Interval(0,1).or(Interval(1,2)).has(1)", "false");
    answer(
        "Interval(0,1).or(Interval(1,2)).or(Interval(1,1,\"[]\")).has(1)",
        "true",
    );
    answer("Interval(0,1).and(Interval(1,2)).has(1)", "false");
    key_variants(
        r#"Interval(-1,2,"[)").of("t")"#,
        &[
            "-1 ≤ t < 2",
            "[-1, 2)",
            "{t | -1 ≤ t < 2}",
            r"\{t \mid -1 \le t < 2\}",
        ],
        &["-1 ≤ x < 2", "(-1, 2)", "{x | -1 ≤ t < 2}"],
    );
    key_variants(r#"P("x^3-6x").maxima()"#, &["(-√2, 4√2)"], &["(√2, -4√2)"]);
    key_variants(
        r#"Inequality(P("-2y+x"),">",3).solvedFor("y")"#,
        &["y < x/2-3/2"],
        &["y > x/2-3/2"],
    );
}

#[test]
fn written_arithmetic_keeps_structure() {
    key_variants("Sum(3,4)", &["3+4", "4 + 3"], &["7", "5+2", "1+3+3", "3*4"]);
    key_variants(
        "Product(2,Sum([8,7]))",
        &["(7+8)×2", "2(8+7)", r"2\cdot(7+8)"],
        &["30", "2*8+7", "2*8+2*7", "2(8-7)"],
    );
    key_variants(
        "Difference(12,5)",
        &["12-5", "-5+12"],
        &["5-12", "7", "12+5"],
    );
    key_variants(
        r#"Quotient(48,6)"#,
        &["48÷6", r"\frac{48}{6}", "48/6"],
        &["8", "24/3", "6÷48"],
    );
    key_variants(
        "Power(10,3)",
        &["10^3", "10³", r"10^{3}"],
        &["1000", "3^10", "10*10*10"],
    );
    key_variants(
        r#"Product(6,"n")"#,
        &["6n", "n*6"],
        &["3n+3n", "n+n+n+n+n+n", "6x"],
    );
    key_variants(
        r#"expanded("3.45")"#,
        &["3+0.4+0.05", ".05+3+0.4"],
        &["3.45", "3+0.45", "3+4+5"],
    );
    key_variants(
        r#"expanded(3025).places()"#,
        &["3×1000 + 2×10 + 5×1"],
        &["3000+20+5", "3×100+2×10+5×1"],
    );
    key_variants(
        "primePowers(72)",
        &["2^3 × 3^2", "3² × 2³"],
        &["72", "2*2*2*3*3"],
    );
    key_variants(
        "primes(72).repeated()",
        &["2×2×2×3×3", "3*2*2*3*2"],
        &["72", "2^3*3^2"],
    );
    answer("primes(72).list()", "2, 2, 2, 3, 3");
    answer("Product(2,Sum(8,7)).value()", "30");
    answer("Quotient(5,2).value()", "5/2");
    answer("Power(2,10).value()", "1024");
    answer("expanded(3025).places().value()", "3025");
    for x in [
        "Sum([3])",
        "Product(2)",
        "expanded(-1)",
        "expanded(0)",
        r#"Sum("x",2).value()"#,
        "Quotient(1,0).value()",
        "Sum(3,4).places()",
        "Power(2,1000000000).value()",
    ] {
        reject(x)
    }
}

#[test]
fn definite_integral_and_summation_notation() {
    key_variants(
        r#"Integral(P("x^2"),"x",1,3)"#,
        &[
            r"\int_{1}^{3} x^{2}\,dx",
            "∫_1^3 t² dt",
            r"\int_0^2 (t+1)^2 dt",
        ],
        &[
            "26/3",
            r"\int_0^2 t^2 dt",
            r"\int_1^3 x^2 dt",
            r"\int_3^1 x^2 dx",
        ],
    );
    key_variants(
        r#"Sigma(P("2i-1"),"i",1,5)"#,
        &[r"\sum_{k=1}^{5}(2k-1)", r"Σ_{i=0}^4 (2i+1)"],
        &[
            "25",
            r"\sum_{k=1}^{5}2k-1",
            r"\sum_{j=1}^{5}(2i-1)",
            r"\sum_{j=1}^{6}(2j-1)",
        ],
    );
    answer(r#"Integral(P("x^2"),"x",1,3).value()"#, "26/3");
    answer(r#"Sigma(P("2i-1"),"i",1,5).value()"#, "25");
    for s in [
        r#"Integral(P("x^2"),"n",0,3)"#,
        r#"Sigma(P("i^2"),"i",1,3/2)"#,
    ] {
        reject(s)
    }
}

#[test]
fn summation_keeps_the_upper_bound_symbolic() {
    key_variants(
        r#"Sigma(P("3i+1"),"i",1,P("n"))"#,
        &[r"\sum_{i=1}^{n}(3i+1)", r"\sum_{k=0}^{n-1}(3k+4)"],
        &[r"\sum_{k=0}^n(3k+4)", r"\sum_{k=0}^{m-1}(3k+4)"],
    );
    for (src, key) in [
        (r#"sigma(P("i^2"),"i",1,P("n")).at(5)"#, "55"),
        (r#"Sigma(P("2k+3"),"k",0,P("n-1")).value().at(4)"#, "24"),
        (
            r#"sigma(P("i*j"),"i",1,P("n")).at(record("n",5,"j",2))"#,
            "30",
        ),
        (r#"sigma(P("i^3"),"i",P("n"),P("n+3")).at(2)"#, "224"),
        (r#"sigma(3*pow(2,P("k")),"k",0,P("n-1")).at(4)"#, "45"),
        (r#"sigma(pow(1/2,P("k"))*6,"k",0,"inf")"#, "12"),
    ] {
        answer(src, key)
    }
    for s in [
        r#"sigma(P("i"),"i",1,P("i"))"#,
        r#"sigma(P("i"),"i",1/2,P("n"))"#,
    ] {
        reject(s)
    }
}

#[test]
fn polynomial_presentation_and_long_division() {
    key_variants(
        r#"P("x^2-6x+10").vertexForm()"#,
        &["(x-3)^2+1", "1+(x-3)^2"],
        &["x^2-6x+10", "(x+3)^2+1", "(x-3)(x-3)+1"],
    );
    key_variants(
        r#"P("-2x^2+6x+1").vertexForm()"#,
        &[
            r"-2\left(x-\frac{3}{2}\right)^2+\frac{11}{2}",
            "-2(x-1.5)^2+5.5",
        ],
        &["-2x^2+6x+1", "-2(x-1.5)^2+1"],
    );
    key_variants(
        r#"P("x^2+2x-3").standard()"#,
        &["x²+2x-3"],
        &["-3+x^2+2x", "x+x+x^2-3", "(x-1)(x+3)"],
    );
    key_variants(
        r#"P("2x+y+3").standard()"#,
        &["2x+y+3"],
        &["y+2x+3", "2x+3+y"],
    );
    key_variants(
        r#"P("x^3-x-1").dividedBy(P("x-2"))"#,
        &[
            r"x^2+2x+3+\frac{5}{x-2}",
            r"x^2+2x+3-\frac{5}{2-x}",
            "x^2+2x+3 R 5",
            "x^2+2x+3, remainder 5",
            "5/(x-2)+3+2x+x^2",
        ],
        &[
            "(x^3-x-1)/(x-2)",
            "x^2+2x+3 R 6",
            "x^2+2x+3+5/(x-1)",
            "x^2+2x+(3x-1)/(x-2)",
            "x^2+x+x+3+5/(x-2)",
        ],
    );
    key_variants(
        r#"P("x^2+3x+2").dividedBy(P("x^2-1"))"#,
        &[r"1+\frac{3}{x-1}", r"1+\frac{3x+3}{x^2-1}"],
        &[r"\frac{x+2}{x-1}"],
    );
    answer(r#"P("x^2-4").dividedBy(P("x-2"))"#, "x + 2");
    reject(r#"P("x+2").vertexForm()"#);
}

#[test]
fn author_selected_algebra_forms_are_exact_and_domain_safe() {
    key_variants(
        r#"P("x^2-1").anyForm()"#,
        &["(x-1)(x+1)", "x²-1", "x*x-1", "(x^4-1)/(x^2+1)"],
        &["x^2+1", "x^2-1+y-y", "(x^3-x)/x", "x²-1+1/0"],
    );
    key_variants(
        r#"rational(1,P("x^2")).anyForm()"#,
        &["1/x²", "x^-2", "1/(x*x)"],
        &["1/x", "(x-1)/(x^3-x^2)"],
    );
    key_variants(
        r#"P("x^2-4").as(Product(P("x+2"),P("x-2")))"#,
        &["(x-2)(x+2)"],
        &["x^2-4", "(x-2)^2"],
    );
    key_variants(
        r#"P("x^2-2").as(Product(Sum("x",root(2)),Difference("x",root(2))))"#,
        &["(x-√2)(x+√2)"],
        &["x^2-2", "(x-2)(x+2)"],
    );
    reject(r#"P("x^2-2").as(Product(P("x+2"),P("x-2")))"#);
    reject(r#"P("x+1").as(Quotient(P("x^2-1"),P("x-1")))"#);
}

#[test]
fn open_form_exact_numbers() {
    key_variants(
        "root(18).anyForm()",
        &["3√2", "√18", "6/√2", r"\frac{6}{\sqrt{2}}"],
        &["4.24", "√18+x-x", "√18+0/0", "√19"],
    );
}

#[test]
fn preserves_variables_and_domains_in_any_form_and_primitives() {
    key_variants(
        r#"(P("6x")*P("x^2+1")^2).integral()"#,
        &["(x^2+1)^3+C", "x^6+3x^4+3x^2+K", "k+(x²+1)³"],
        &[
            "(x^2+1)^3",
            "(x^2+1)^3+2C",
            "(x^2+1)^3+0/x+C",
            "x^6+3x^4+3x^2+1+C",
        ],
    );
    key_variants(
        r#"P("3k^2").integral()"#,
        &["k^3+C", "K+k^3"],
        &["k^3+k", "k^3+K/C"],
    );
    key_variants(
        r#"P("x^2-y^2").anyForm()"#,
        &["(x-y)(x+y)", "x²-y²", r"\frac{2x^2-2y^2}{2}"],
        &[
            "x^2-y^2+z-z",
            "(x^2-y^2)x^{0}",
            "(x^2-y^2)/(x-x+1)^0",
            "x^2+y^2",
        ],
    );
}

#[test]
fn same_solve_calls_for_systems_and_candidates() {
    for (src, want) in [
        ("solve([[1,1,10],[1,-1,2]])", "6, 4"),
        ("solve([[1,2,3],[2,4,6]])", "(t, -(1/2)t + 3/2)"),
        ("solve([[1,2,3],[2,4,7]])", "∅"),
        ("solve([[3,2]])", "2/3"),
        ("solve([[0,1,0,3],[1,0,1,5],[2,0,1,7]])", "2, 3, 3"),
        (r#"solve("sqrt",P("x+2"),P("x"))"#, "2"),
        (r#"solve("abs",P("x-2"),3)"#, "-1, 5"),
        (r#"solve("abs",P("x"),-4)"#, "∅"),
        (r#"solve("ratio",P("x^2-1"),P("x-1"),2)"#, "∅"),
        (r#"solve("ratio",P("x^2-1"),P("x-1"),4)"#, "3"),
        (r#"solve(root(P("x+2"))-P("x"))"#, "2"),
        (r#"root(P("x+1"),3).at(7)"#, "2"),
        (r#"P("x-2").pow(-2).at(4)"#, "1/4"),
        (r#"P("x+y").eq(P("y+x"))"#, "true"),
        (r#"P("x+y").eq(P("x-y"))"#, "false"),
        (r#"P("x-x").eq(0)"#, "true"),
    ] {
        answer(src, want)
    }
    for src in [
        "solve([])",
        "solve([[1,1]]) + 2",
        "solve([[1,2,3]])",
        r#"solve("ratio",P("x"),P("x"),1)"#,
        r#"solve("sqrt",P("x"),P("y"))"#,
        r#"solve("abs",P("x"))"#,
        r#"solve(P("x"),2)"#,
        r#"P("x-2").pow(-2).at(2)"#,
        r#"root(P("n"),0)"#,
    ] {
        reject(src)
    }
}

#[test]
fn symbolic_factorials_and_counts() {
    for (src, want) in [
        (
            r#"let n=P("n"); factorial(n+2)/factorial(n)"#,
            "n^2 + 3n + 2",
        ),
        (
            r#"let n=P("n"); factorial(n.mul(2)).div(factorial(n.mul(2).sub(2)))"#,
            "4n^2 - 2n",
        ),
        (
            r#"let n=P("n"); (factorial(n-1)/factorial(n+1)).at(3)"#,
            "1/12",
        ),
        (r#"let n=P("n"); factorial(n).div(factorial(n))"#, "1"),
        (r#"arrange(P("n"),3)"#, "n^3 - 3n^2 + 2n"),
        (r#"choose(P("n"),2).at(10)"#, "45"),
        (r#"choose(P("x+y"),2).at(record("x",3,"y",5))"#, "28"),
        (r#"factorial(P(5))"#, "120"),
    ] {
        answer(src, want)
    }
    for src in [
        r#"factorial(P("x"))"#,
        r#"factorial(P("2n"))/factorial(P("n"))"#,
        r#"factorial(P("n+1/2"))/factorial(P("n"))"#,
        r#"factorial(P("n"))/2"#,
        r#"arrange(P("a"),41)"#,
        r#"choose(P("n"),-1)"#,
    ] {
        reject(src)
    }
}

#[test]
fn selects_by_computation_instead_of_encoding_known_positions() {
    answer(r#"select([11,14,15,18],"mod",2,1)"#, "11, 15");
    answer(r#"select([-4,0,1,3,5],"mod",3,2)"#, "-4, 5");
    answer(r#"select([0,2,4,6],P("x").where(">",2))"#, "4, 6");
    answer(r#"select([-2,-1,0,1,2,3],P("x^2"),"=",4)"#, "-2, 2");
    answer(r#"select([[1,2],[2,3],[3,10]],P("x^2"),"<")"#, "1, 3");
    answer(r#"select([[2,9],[1,3],[5,5]],P("x+2"),">=")"#, "1, 5");
    answer(r#"select([3,2,1,2],P("x-2"),"<=",0)"#, "2, 1, 2");
    for src in [
        r#"select([1],"mod",0,0)"#,
        r#"select([1,2],"mod",2,2)"#,
        r#"select([[2,4,5]],P("x"),">")"#,
        r#"select([1,2],P("x"),">")"#,
        r#"select(["abc"],P("x^2").where(">",-1))"#,
        r#"select([],P("x"),"bad",3)"#,
    ] {
        reject(src)
    }
}

#[test]
fn rounding_algebraic_roots_to_a_given_step() {
    answer(r#"rounded(zero(P("x^2-2"),1,2),0.001)"#, "707/500");
    answer(r#"rounded(zeros(P("x^2-2"),-2,2),0.05)"#, "-7/5, 7/5");
    answer(r#"rounded(zero(P("x+3/8"),-1,0),1/4)"#, "-1/2");
    answer(r#"rounded(zero(P("x-7/8"),0,1),1/4)"#, "1");
    answer(r#"rounded(zero(P("x^2-2"),1,2),0.1,"up")"#, "3/2");
    answer(r#"rounded(zero(P("x+1"),-2,3),1/2,"up")"#, "-1");
    for src in [
        r#"rounded(zero(P("x^2-2"),-2,2),0.1)"#,
        r#"rounded(zero(P("x"),-1,1),0)"#,
        r#"rounded(zeros(P("x^2+1"),-1,1),0.1,"bad")"#,
    ] {
        reject(src)
    }
}

#[test]
fn text_filters_and_unambiguous_clock_digits() {
    answer(r#"len(select(["cat","dog","cat"],"=","cat"))"#, "2");
    answer(r#"len(select(["cat","dog","cat"],"!=","cat"))"#, "1");
    key_variants(
        r#"Time(3-1,11*5,"p.m.")"#,
        &["2:55pm", "2:55 p.m.", "14:55", "02:55 PM"],
        &["14:5.5", "2:55 am", "2:55", "14:5 5", "14:55pm"],
    );
}

#[test]
fn complex_roots_polar_form_and_unit_powers() {
    for s in [
        "Complex.polar(2,PI/3)==1+I*sqrt(3)",
        "Complex.polar(2,PI/3)*Complex.polar(3,PI/6)==6*I",
        "Complex.polar(1,2*PI/3)^3==1",
        "Complex.root(-9)*Complex.root(-4)==-6",
        "Complex.root(-12)==2*I*sqrt(3)",
        "Complex.root(16)==4",
        "Complex.root(0)==0",
        "Complex.root(Complex(3,4))==2+I",
        "Complex.root(Complex(3,-4))==2-I",
        "Complex.root(I)==(1+I)*sqrt(2)/2",
        "Complex.root(Complex(5,12))^2==5+12*I",
        "Complex.root(Complex(-1,2))^2==-1+2*I",
        "Complex(3).re()==3",
        "Complex(3).im()==0",
        "I.pow(2026)==-1",
        "I^(-2027)==I",
        "I^2147483647==-I",
        "((1+I)/root(2))^1001==(1+I)/root(2)",
        "inDegrees(1)*PI==180",
    ] {
        answer(s, "true")
    }
    answer("inDegrees(atan.all(1)).within(0,360)", "45, 225");
    for s in [
        "Complex.root(I,1)",
        "Complex.polar(I,PI)",
        "Complex.root()",
        "Complex(1,2,3)",
        "Complex.root(Complex(1,1)).nope()",
        "(1+I)^100000",
        "Complex.polar(1,I)",
    ] {
        reject(s)
    }
}

#[test]
fn calculator_overloads_and_exact_scientific_literals() {
    for (src, want) in [
        ("rounded(-0.78)", "-1"),
        ("rounded(-5/2)", "-3"),
        ("rounded(1.5)", "2"),
        (r#"rounded("0.78",0.01)"#, "39/50"),
        (r#"F("0.70").div("0.10")"#, "7"),
        (r#"log("1/8",2)"#, "-3"),
        (r#"binomial(10,"0.3").mean()"#, "3"),
        ("F(P(5) * 2)", "10"),
        (r#"mod("7.5",2)"#, "3/2"),
        ("mod(-7.5,2)", "1/2"),
        ("mod(7.5,-2)", "-1/2"),
        ("F(3,2).mod(1)", "1/2"),
        ("log(1e22,10)", "22"),
        ("log(1E-7,10)", "-7"),
        ("1.2e+1 + 3e-2", "1203/100"),
        (
            "Point(solve([[1,1,1,6],[2,-1,1,3],[1,2,-1,2]]))",
            "(1, 2, 3)",
        ),
        ("Vector([1,2,3]).dot(Vector(2,3,4))", "20"),
    ] {
        answer(src, want)
    }
    key_variants(
        r#"Data([1,2,3,4]).line([2,4,5,9]).equation(0.1)"#,
        &["y=2.2x-0.5"],
        &["y=2x-0.5"],
    );
    for s in [
        "Point(1)",
        "Vector([1])",
        "Point([1,2,3,4,5])",
        "mod(2,0)",
        "1e",
        "1e+-2",
        "1e999",
        r#"rounded("70cm")"#,
        r#"rounded("0.50",0)"#,
        r#"log("bad",10)"#,
    ] {
        reject(s)
    }
}

#[test]
fn partial_antiderivatives_and_substitution() {
    answer(
        r#"P("x^2*y").antiderivative("x").derivative("x").eq(P("x^2*y"))"#,
        "true",
    );
    answer(
        r#"P("x^2").antiderivative("y").derivative("y").eq(P("x^2"))"#,
        "true",
    );
    answer(
        r#"P("x^2+1").at(record("x",P("x+1"))).eq(P("x^2+2x+2"))"#,
        "true",
    );
    answer(
        r#"P("xy+x").at(record("x",P("y"),"y",P("x"))).eq(P("xy+y"))"#,
        "true",
    );
    reject(r#"P("x^2").antiderivative("xy")"#);
}

#[test]
fn greek_letters_and_indexed_values() {
    key_variants(
        r#"P("\\theta").mul(P("r"))"#,
        &[r"r\theta", "rθ", "ϑr"],
        &["rt", "rΘ", "thetar", "rπ"],
    );
    key_variants(
        r#"P("θ").mul(P("r").pow(2)).div(2)"#,
        &["r²θ/2", r"\frac{1}{2}r^2\theta"],
        &[r"r\theta^2/2"],
    );
    key_variants(
        r#"P("\\alpha").add(P("\\beta")).pow(2)"#,
        &[r"\alpha^2+2\alpha\beta+\beta^2", "α²+2αβ+β²"],
        &["α²+β²", "α²+2αβ+β"],
    );
    key_variants(
        r#"P("\\phi")+P("\\varphi")+P("φ")"#,
        &["3φ", r"3\phi"],
        &["3θ"],
    );
    key_variants(
        r#"(P("x_1")+P("x_2"))/2"#,
        &["x_1/2+x_2/2", r"\frac{x_{1}+x_2}{2}"],
        &["x/2+x_2/2", "x_1+x_2"],
    );
    key_variants(r#"P("x_1")-P("x")"#, &["x_1-x"], &["0", "x_2-x"]);
    key_variants(
        r#"P("θ_0")+P("ω")*P("t")"#,
        &[r"\theta_0+t\omega", "ωt+θ_0"],
        &["θ+tω"],
    );
    key_variants(
        r#"Power("x_1",2)"#,
        &["x_1²", r"x_{1}^{2}"],
        &["x²", "x_2^2"],
    );
    key_variants(r#"Sum("\\theta",1)"#, &["θ+1", r"1+\theta"], &["x+1"]);
    answer(r#"P("x_1*x_2").at(record("x_1",5,"x_2",3))"#, "15");
    answer(r#"P("θr^2").derivative("θ").at(4)"#, "16");
    answer(r#"P("x_1^2").degree("x_1")"#, "2");
    answer(r#"P("\\vartheta")-P("θ")"#, "0");
    for s in [
        r#"P("π")"#,
        r#"P("\\foo")"#,
        r#"P("x_")"#,
        r#"P("x_{foo}")"#,
        r#"P("x_{3")"#,
    ] {
        reject(s)
    }
}

#[test]
fn portable_algebra_names() {
    for expr in [
        r#"P("x_1")"#,
        r#"P("x_1x_2+θ_0")"#,
        r#"P("x_1^2").vertexForm()"#,
    ] {
        let value = run(expr, None, None).unwrap().value;
        let encoded = serde_json::to_string(&value).unwrap();
        assert!(encoded.contains("x_1"), "{encoded}");
        assert!(!encoded.chars().any(|c| c as u32 >= 0xf0000));
        assert_eq!(
            serde_json::from_str::<math_engine_core::Value>(&encoded).unwrap(),
            value
        );
        assert!(!value
            .format_latex(None)
            .unwrap()
            .chars()
            .any(|c| c as u32 >= 0xf0000));
    }
    key_variants(r#"P("rθ")"#, &[r"\theta r", r"r\theta"], &[r"\thetar"]);
    key_variants(r#"P("x¹²")"#, &["x^12", "x¹²"], &["x^2", "x¹²3"]);
    key_variants(r#"P("x")"#, &["x"], &["x*x⁰", "2x/2"]);
    key_variants(r#"P("x")*6+1"#, &["6x+1"], &["2*3x+1", "1+12x/2"]);
}

#[test]
fn multivariable_fractions() {
    for (src, expected) in [
        (
            r#"P("6a^2b-9ab^2").div(P("4a^2-9b^2"))"#,
            r"\frac{3ab}{2a + 3b}",
        ),
        (r#"P("18x^4y^2")/P("12xy^5")"#, r"\frac{3x^3}{2y^3}"),
        (r#"P("x^2-y^2").div(P("(x-y)^2"))"#, r"\frac{x + y}{x - y}"),
        (
            r#"P("ac+bc+a+b").div(P("(c^2-1)(a+b)^2"))"#,
            r"\frac{1}{ac + bc - a - b}",
        ),
        (r#"P("xy+xz").div(P("y^2-z^2"))"#, r"\frac{x}{y - z}"),
        (r#"P("x").div(P("y")).derivative("y")"#, r"\frac{-x}{y^2}"),
        (r#"P("x").div(P("y")).derivative("x")"#, r"\frac{1}{y}"),
        (r#"P("x").div(P("y")).pow(-2)"#, r"\frac{y^2}{x^2}"),
        (
            r#"P("x").div(P("x+1")).pow(-2)"#,
            r"\frac{x^2 + 2x + 1}{x^2}",
        ),
        (
            r#"(P("x")/3+F(1,2)).div(P("x")-F(1,4))"#,
            r"\frac{4x + 6}{12x - 3}",
        ),
        (r#"P("x-3").div(P("-2x+4"))"#, r"\frac{-x + 3}{2x - 4}"),
        (r#"P("x^2-25").div(P("x+5")).factored()"#, "x - 5"),
        (r#"(P("x^2-y^2")/P("x-y")).factored()"#, "x + y"),
        (r#"P("x+y").div(P("x-y")).at(record("x",5,"y",3))"#, "4"),
        (
            r#"P("x+y").div(P("x-y")).at(record("x",5))"#,
            r"\frac{-y - 5}{y - 5}",
        ),
        (
            r#"let x=P("x");let h=P("h");let f=P(3,-1,0);(f.at(record("x",x+h))-f)/h"#,
            "3h + 6x - 1",
        ),
        (
            r#"let x=P("x");let h=P("h");let f=1/x;(f.at(record("x",x+h))-f)/h"#,
            r"\frac{-1}{hx + x^2}",
        ),
        (
            r#"let f=P("x^2+y^2")-25;(-f.derivative("x")/f.derivative("y")).at(record("x",3,"y",4))"#,
            "-3/4",
        ),
        (r#"P("x^2-y^2").div(P("(x-y)^2")).top()"#, "x + y"),
        (r#"P("x^2-y^2").div(P("(x-y)^2")).bottom()"#, "x - y"),
        (r#"P("x-3").div(P("-2x+4")).bottom()"#, "2x - 4"),
    ] {
        answer(src, expected)
    }
    key_variants(
        r#"P("x^2-y^2").div(P("(x-y)^2"))"#,
        &[
            "(x+y)/(x-y)",
            r"\dfrac{x+y}{x-y}",
            r"-\frac{x+y}{y-x}",
            r"\frac{-x-y}{y-x}",
        ],
        &[
            "(x-y)/(x+y)",
            "x+y/x-y",
            "(2x+2y)/(2x-2y)",
            "(x^2-y^2)/(x-y)^2",
            "(x+y+z-z)/(x-y)",
            "(x+y)/(x-y) + 1",
        ],
    );
    key_variants(
        r#"P("x^2-y^2").div(P("(x-y)^2")).anyForm()"#,
        &["(x+y)/(x-y)", "(2x+2y)/(2x-2y)", "(x^2-y^2)/(x-y)^2"],
        &[
            "(x+y)/(x-y)+z-z",
            "(x+y)/(x-y)+0/y",
            "(x+y)/(x-y)+1",
            "(x+y)/(x-y) * (x+y)/(x+y)",
        ],
    );
    key_variants(
        r#"P("x^2-16").div(P("x^2-x-12"))"#,
        &["(x+4)/(x+3)", r"-\frac{x+4}{-x-3}"],
        &[
            "(2x+8)/(2x+6)",
            r"\frac{x+x+4-x}{x+3}",
            r"\frac{x+4}{1(x+3)}",
            "(x+4)/(x+3)+0",
        ],
    );
    key_variants(
        r#"P("x^2-1").div(P("2x+2"))"#,
        &["(x-1)/2", r"\frac{x-1}{2}", r"\frac{1}{2}x - \frac{1}{2}"],
        &["(2x-2)/4", "x-1/2"],
    );
    for src in [
        r#"P("x+y").div(P("x-y")).at(2)"#,
        r#"P("x^2-y^2").div(P("x-y")).at(record("x",2,"y",2))"#,
        r#"P("x").div(P("y")).derivative()"#,
        r#"P("x").div(P("y")).pow(-1).at(record("y",0,"x",2))"#,
        r#"P("x").div(P("y")).at(record("y",0))"#,
        r#"P("x").div(P("y")).pow(99)"#,
        r#"P("x").div(P("y")).pow(F(1,2)).at(record("x",1,"y",0))"#,
        r#"P("x").div(P("y")).pow(F(1,2)).at(record("x",-1,"y",1))"#,
        r#"P("x+y").div(P("x-x"))"#,
        r#"P("x-1").div(P("x-1")).at(1)"#,
        r#"P("x+y").div(P("x-y")).factored()"#,
    ] {
        reject(src)
    }
}

#[test]
fn isolate_formulas() {
    answer(
        r#"let x=P("x");let y=P("y");Equation(x,(3*y-2).div(y+4)).solvedFor("y")"#,
        r"y = \frac{-4x - 2}{x - 3}",
    );
    answer(
        r#"Equation(1/P("p")+1/P("q"),1/P("f")).solvedFor("q")"#,
        r"q = \frac{-fp}{f - p}",
    );
    answer(
        r#"Equation(P("A"),P("p+prt")).solvedFor("t")"#,
        r"t = \frac{A - p}{pr}",
    );
    answer(
        r#"Equation(P("A"),P("p+prt")).solvedFor("t").right.at(record("A",12,"p",6,"r",2))"#,
        "1/2",
    );
    key_variants(
        r#"Equation(P("x"),P("3y-2").div(P("y+4"))).solvedFor("y","f^{-1}(x)")"#,
        &[
            r"f^{-1}(x) = \frac{4x + 2}{3 - x}",
            "f^{-1}(x) = -(4x + 2)/(x - 3)",
        ],
        &[
            "y=(-4x-2)/(x-3)",
            "f(x)=(-4x-2)/(x-3)",
            "f^{-1}(x) = (4x+2)/(x-3)",
        ],
    );
    for src in [
        r#"Equation(P("x^2"),-4).solvedFor("x")"#,
        r#"Equation(P("x"),P("x")/P("y")).solvedFor("z")"#,
        r#"Equation(1/P("x"),0).solvedFor("x")"#,
        r#"Equation(P("x^2-1").div(P("x-1")),2).solvedFor("x")"#,
        r#"Equation(P("x"),P("x")).solvedFor("x")"#,
        r#"Inequality(P("xy"),">",2).solvedFor("x")"#,
    ] {
        reject(src)
    }
}

#[test]
fn algebraic_coefficients() {
    key_variants(
        r#"P("r").pow(3).mul(PI).mul(F(4,3))"#,
        &[
            r"\frac{4\pi}{3}r^3",
            r"\frac{4}{3}\pi r^3",
            r"\frac{4\pi r^3}{3}",
            "4πr³/3",
        ],
        &["4πr²/3", "4πr³", "4.19r³", "4πr³/3+y-y", "4πr³/3+0/r"],
    );
    key_variants(
        r#"P("s").pow(2).mul(root(3)).div(4)"#,
        &[r"\frac{\sqrt{3}}{4}s^2", r"\frac{s^2\sqrt{3}}{4}", "√3s²/4"],
        &["√3s/4", "√3s²/2", "√(3s²)/4"],
    );
    key_variants(
        r#"P("x")*root(18)"#,
        &["3√2x", r"3x\sqrt{2}"],
        &["√18x", "3√2", "4.24x", "3√3x"],
    );
    key_variants(
        r#"P("r")*2+P("r")*PI"#,
        &["2r+πr", "(2+π)r", "r(π+2)"],
        &["2πr", "2r+π", "5.14r"],
    );
    key_variants(
        r#"(P("x")+root(3))^2"#,
        &["x^2+2√3x+3", r"3+2x\sqrt{3}+x²"],
        &["x²+3", "x²+√12x+3", "x²+2√3+3"],
    );
    key_variants(
        r#"P("x^2-2y^2").as(Product(Sum("x",Product(root(2),"y")),Difference("x",Product(root(2),"y"))))"#,
        &["(x+√2y)(x-√2y)"],
        &["x²-2y²", "(x+√2y)²"],
    );
    key_variants(
        r#"P("x^2-2y^2").anyForm()"#,
        &["x²-2y²", "(x+√2y)(x-√2y)"],
        &["(x+√2y)^2", "x²-2y²+z-z", "x²-2y²+0/y"],
    );
    answer(r#"(P("x")+root(5))*(P("x")-root(5))"#, "x^2 - 5");
    answer(r#"((P("x")+root(3))^2).at(root(3))"#, "12");
    answer(r#"(P("x^2")*PI).derivative().at(3)/PI"#, "6");
    answer(r#"(P("x^2")*PI).integral(0,3)/PI"#, "9");
    answer(r#"P("rθ").at(record("r",4,"θ",PI/2))/PI"#, "2");
    answer(r#"P("x^2+y^2").at(record("x",root(2),"y",root(3)))"#, "5");
    answer(r#"(P("xy")*root(5)).derivative("y").at(root(5))"#, "5");
    answer(r#"(P("x^2")*root(5)+2).coef(2)*root(5)"#, "5");
    answer(r#"(P("x^2-y^2")*PI).degree("y")"#, "2");
    answer(r#"(P("x")*root(2)-4).roots()[0]/root(2)"#, "2");
    key_variants(
        r#"(P("x^2-4")*PI).where("<",0)"#,
        &["-2<x<2", "(-2,2)"],
        &["[-2,2]", "x>0"],
    );
    key_variants(
        r#"(P("θ")-2*PI).where("<",0)"#,
        &["θ<2π", r"\theta < 2\pi", "(-∞,2π)"],
        &["θ≤2π", "x<2π", "θ<6.28"],
    );
    key_variants(
        r#"(P("x")*root(2)-4).where("<=",0)"#,
        &["x≤2√2"],
        &["x<2√2", "x≤4√2"],
    );
    key_variants(
        r#"(P("x^2")*root(2)-3*P("x")+root(2)).roots()"#,
        &["√2/2, √2"],
        &["1, 2", "√2"],
    );
    reject(r#"P("x")*root(-1)"#);
    reject(r#"P("x")/(root(8)-2*root(2))"#);
}

#[test]
fn formulas_with_pi_and_roots() {
    for (src, key) in [
        (r#"P("C").div(PI.mul(2))"#, r"\frac{C}{2\pi}"),
        (r#"let r=P("r"); (2*r*PI).div(r^2*PI)"#, r"\frac{2}{r}"),
        (r#"P("x^2-2").div(P("x")-root(2))"#, r"x + \sqrt{2}"),
        (r#"P("x")*root(2)/(2*P("y"))"#, r"\frac{\sqrt{2}x}{2y}"),
        (r#"P("x")/(P("y")*root(2))"#, r"\frac{\sqrt{2}x}{2y}"),
        (r#"P("x")/(PI+1)"#, r"\frac{x}{1 + \pi}"),
        (
            r#"Equation(P("V"),P("r^2h")*PI).solvedFor("h")"#,
            r"h = \frac{V}{\pi r^2}",
        ),
        (
            r#"Equation(P("V"),P("r^2h")*PI/3).solvedFor("h")"#,
            r"h = \frac{3V}{\pi r^2}",
        ),
        (
            r#"Equation(P("C"),2*PI*P("r")).solvedFor("r")"#,
            r"r = \frac{C}{2\pi}",
        ),
        (
            r#"Equation(P("y"),P("x^2-4")*PI).solvedFor("y")"#,
            r"y = \pi x^2 - 4\pi",
        ),
        (
            r#"Equation(P("y")*root(2),P("x")*2).solvedFor("y")"#,
            r"y = \sqrt{2}x",
        ),
        (r#"Line(Point(0,0),Point(1,root(3)))"#, r"y = \sqrt{3}x"),
        (r#"Line(Point(0,2),root(2))"#, r"y = \sqrt{2}x + 2"),
    ] {
        answer(src, key)
    }
    key_variants(
        r#"Equation(P("V"),P("r^2h")*PI).solvedFor("h")"#,
        &["h=V/(πr²)", r"h=\frac{V}{r^2\pi}"],
        &["h=V/πr²", "h=V/(2πr²)", "h=V/(πr)"],
    );
    key_variants(
        r#"P("x").div(P("x+1")).add(root(2))"#,
        &[r"\frac{x+\sqrt{2}x+\sqrt{2}}{x+1}"],
        &[r"\frac{x+\sqrt{2}}{x+1}"],
    );
    key_variants(
        r#"asymptotes(P(1).div(P("x^2-2")))"#,
        &["x = √2, x = -√2, y = 0"],
        &["x = √2, y = 0"],
    );
    reject(r#"(P("x^2-2")/(P("x")-root(2))).at(root(2))"#);
}

#[test]
fn logs_of_sums_and_nested_roots() {
    key_variants(
        "ln(1+root(2))",
        &["ln(1+√2)", r"\ln(\sqrt{2}+1)"],
        &["ln(2)", "ln(√2)+1", "0.88137"],
    );
    key_variants(
        "2*ln(1+PI)",
        &["2ln(1+π)", r"2\ln(1+\pi)"],
        &["ln(2+π)", "ln(1+2π)", "ln(π)+2"],
    );
    for (p, v) in [
        ("round(ln(1+root(2)),10)", "0.881373587"),
        ("round(ln(root(2)-1),10)", "-0.881373587"),
        ("round(ln(1+PI),8)", "1.42108041"),
        ("round(ln(1-1/PI),8)", "-0.3831801"),
        ("exp(ln(1+root(2)))-root(2)", "1"),
        ("exp(ln(PI+1))-PI", "1"),
        ("exp(2*ln(PI+1))-(PI+1)^2", "0"),
        ("exp(ln(1+root(2))+ln(3))-3*root(2)", "3"),
        (
            "root(10+root(24)+root(40)+root(60))-root(2)-root(3)-root(5)",
            "0",
        ),
        (
            "root(10+root(24)-root(40)-root(60))-root(2)-root(3)+root(5)",
            "0",
        ),
        ("(1+root(2,3))*(1/(1+root(2,3)))", "1"),
        ("(1+root(2,4))*(1/(1+root(2,4)))", "1"),
    ] {
        let value = run(p, None, None)
            .unwrap_or_else(|e| panic!("{p}: {e}"))
            .value;
        let v = math_engine_core::Rational::parse(v).unwrap();
        assert_eq!(value, math_engine_core::Value::Rational(v), "{p}");
    }
    key_variants(
        "root(10+root(24)+root(40)+root(60))",
        &["√2+√3+√5"],
        &["√2+√3-√5", "√10"],
    );
    key_variants(
        "1/(1+root(2,3))",
        &[r"\frac{1-\sqrt[3]{2}+\sqrt[3]{4}}{3}"],
        &["1/3", r"\frac{1+\sqrt[3]{2}}{3}"],
    );
    for s in [
        "ln(1-PI)",
        "ln(root(2)-2)",
        "ln(root(3)^2-3)",
        "ln(1+I)",
        "ln(1+PI-1-PI)",
        "1/(root(8,3)-2)",
    ] {
        reject(s)
    }
}

#[test]
fn read_given_expressions_without_losing_domains() {
    for (src, key) in [
        (r#"P("(x+1)/(x-1)").at(3)"#, "2"),
        (r#"P("x^-1").at(2)"#, "1/2"),
        (r#"P("x⁻²").at(2)"#, "1/4"),
        (r#"P("\\frac{x^2-1}{x-2}").at(3)"#, "8"),
        (r#"P("(x+y)/(x-y)").at(record("x",5,"y",2))"#, "7/3"),
        (r#"limit(rational(P("x^2-1"),P("x-1")),1)"#, "2"),
        (r#"P("√2x").at(2)/root(2)"#, "2"),
        (r#"P("3πr²").at(2)/PI"#, "12"),
        (r#"P("θ⁻²").at(2)"#, "1/4"),
        (r#"P("x^2").at(5)"#, "25"),
        (r#"P(PI,0,0).at(2)/PI"#, "4"),
        (r#"P(root(2),0).at(root(2))"#, "2"),
        (r#"known(180,"degrees in a triangle")-50-60"#, "70"),
        (r#"nthTerm([1,2,4,8,16]).at(record("n",4))"#, "8"),
        (r#"nthTerm([1,5,17,53],0).at(record("n",4))"#, "161"),
    ] {
        answer(src, key)
    }
    key_variants(r#"P("(x+1)/(x-1)")"#, &["(x+1)/(x-1)"], &["x-1"]);
    key_variants(r#"solve(P("(x+1)/(x-1)")-1)"#, &["{}", "∅"], &["1"]);
    key_variants(
        r#"rational(P("x^2-1"),P("x-1")).anyForm()"#,
        &["(x²-1)/(x-1)"],
        &["x+1"],
    );
    key_variants(r#"nthTerm([1,2,4,8,16])"#, &["2^{n-1}"], &["2^{n+1}"]);
    for src in [
        r#"P("x/x")"#,
        r#"P("(x^2-1)/(x-1)")"#,
        r#"P("x/x").at(0)"#,
        r#"P("(x^2-1)/(x-1)").at(1)"#,
        r#"P("x^0").at(0)"#,
        r#"P("1/(x-x)")"#,
        r#"P("sin(x)")"#,
        r#"P("x^99999")"#,
        r#"P("x^-99999")"#,
        r#"P("√x")"#,
        r#"P("\\bad{x}")"#,
        r#"P("π")"#,
        r#"known(4,2)"#,
        r#"known(4,"")"#,
        r#"nthTerm([1,2,4,8,16]).at(record("x",4))"#,
    ] {
        reject(src)
    }
}

#[test]
fn isolate_single_powers_as_principal_values_only_for_formulas() {
    answer(r#"Equation(P("x^2"),4).solvedFor("x")"#, "x = 2");
    answer(r#"solve(P("x^2-4"))"#, "-2, 2");
    answer(r#"Equation(P("x^3"),-8).solvedFor("x")"#, "x = -2");
    answer(
        r#"Equation(P("A"),PI*P("r^2")).solvedFor("r")"#,
        r"r = \sqrt{\frac{A}{\pi}}",
    );
    answer(
        r#"Equation(P("V"),4*PI*P("r^3")/3).solvedFor("r")"#,
        r"r = \sqrt[3]{\frac{3V}{4\pi}}",
    );
    answer(
        r#"Equation(P("E"),P("mv^2")/2).solvedFor("v")"#,
        r"v = \sqrt{\frac{2E}{m}}",
    );
    answer(
        r#"Equation(P("A"),PI*P("r^2")).solvedFor("r").right.at(PI*25)"#,
        "5",
    );
    answer(
        r#"Equation(P("E"),P("mv^2")/2).solvedFor("v").right.at(record("E",24,"m",3))"#,
        "4",
    );
    answer(
        r#"Equation(P("c^2"),P("a^2+b^2")).solvedFor("a").right.at(record("c",13,"b",5))"#,
        "12",
    );
    key_variants(
        r#"Equation(P("A"),PI*P("r^2")).solvedFor("r")"#,
        &[
            r"r = \sqrt{\frac{A}{\pi}}",
            r"r = √(A/π)",
            r"r = \frac{\sqrt{A\pi}}{\pi}",
        ],
        &[
            r"r = A/π",
            r"r = -\sqrt{\frac{A}{\pi}}",
            r"r=\sqrt{A\pi}",
            r"r = \sqrt{A}/\pi",
            "r=√(A/π)+0",
        ],
    );
    for src in [
        r#"Equation(P("x^2+x"),4).solvedFor("x")"#,
        r#"Equation(P("x^4+x^2"),4).solvedFor("x")"#,
        r#"Equation(P("x^2").div(P("x")),0).solvedFor("x")"#,
        r#"Equation(P("E"),P("mv^2")/2).solvedFor("v").right.at(record("E",3,"m",0))"#,
        r#"Equation(P("A"),PI*P("r^2")).solvedFor("r").right.at(-PI)"#,
        r#"Inequality(P("x^2"),">",4).solvedFor("x")"#,
    ] {
        reject(src)
    }
}

#[test]
fn reversible_formulas_keep_the_principal_branch_and_check_domains() {
    for (src, expected) in [
        (r#"Equation(sqrt(P("x+3")),5).solvedFor("x")"#, "x = 22"),
        (r#"Equation(root(P("x-1"),3),-2).solvedFor("x")"#, "x = -7"),
        (
            r#"Equation(2*root(P("L")/P("g"))*PI,P("T")).solvedFor("L").right.at(record("T",4*PI,"g",10))"#,
            "40",
        ),
        (r#"Equation(log(P("x"),2),5).solvedFor("x")"#, "x = 32"),
        (
            r#"Equation(exp(P("2x")),7).solvedFor("x").right*2/ln(7)"#,
            "1",
        ),
        (
            r#"Equation(ln(P("x+1")),2).solvedFor("x").right+1==exp(2)"#,
            "true",
        ),
        (r#"Equation(3^P("x"),5).solvedFor("x").right/log(5,3)"#, "1"),
        (
            r#"Equation(2^P("x+1"),20).solvedFor("x").right/log(10,2)"#,
            "1",
        ),
        (r#"Equation(80*(1/2)^P("t/8"),10).solvedFor("t")"#, "t = 24"),
        (r#"Equation(asin(P("x")/2),PI/6).solvedFor("x")"#, "x = 1"),
        (r#"Equation(atan(P("x"))*2,PI/2).solvedFor("x")"#, "x = 1"),
        (
            r#"Equation(acos(P("x")),PI*2/3).solvedFor("x")"#,
            "x = -1/2",
        ),
        (r#"Equation(asin(P("x")),PI/2).solvedFor("x")"#, "x = 1"),
        (
            r#"Equation(P("A"),P("P")*exp(P("rt+0"))).solvedFor("t").right.at(record("A",100,"P",50,"r",ln(2)))"#,
            "1",
        ),
        (
            r#"Equation(10-2*ln(P("x")),6).solvedFor("x").right==exp(2)"#,
            "true",
        ),
        (
            r#"Equation(10/exp(P("x")),5).solvedFor("x").right==ln(2)"#,
            "true",
        ),
        (r#"root(P("x")/P("y")).at(record("x",18,"y",2))"#, "3"),
        (r#"root(P("x")/P("y")).at(record("x",18)).at(2)"#, "3"),
        (r#"log(P("2x"),3).at(9/2)"#, "2"),
        (r#"asin(P("x")).at(1/2)"#, "π/6"),
    ] {
        answer(src, expected)
    }
    for src in [
        r#"Equation(root(P("x+3")),-5).solvedFor("x")"#,
        r#"Equation(ln(P("x")),1).solvedFor("y")"#,
        r#"Equation(1^P("x"),2).solvedFor("x")"#,
        r#"Equation((-2)^P("x"),4).solvedFor("x")"#,
        r#"Equation(2^P("x"),-1).solvedFor("x")"#,
        r#"Equation(asin(P("x")),2).solvedFor("x")"#,
        r#"Equation(atan(P("x")),PI/2).solvedFor("x")"#,
        r#"Equation(acos(P("x")),-PI).solvedFor("x")"#,
        r#"Equation(log(P("x"),1),2).solvedFor("x")"#,
        r#"Equation(sin(P("x")),1).solvedFor("x")"#,
        r#"Equation(abs(P("x")),4).solvedFor("x")"#,
        r#"Equation(P("x")+exp(P("x")),1).solvedFor("x")"#,
        r#"Equation(2*exp(P("x")),P("x")).solvedFor("x")"#,
        r#"Equation(exp(P("x"))*0,1).solvedFor("x")"#,
        r#"Equation(3/exp(P("x")),0).solvedFor("x")"#,
        r#"root(P("x")/P("y")).at(record("x",18,"y",0))"#,
        r#"root(P("x")/P("y")).at(record("x",18,"z",2))"#,
        r#"root(P("x")/P("y")).at(2)"#,
        r#"sin(P("x"))+true"#,
    ] {
        reject(src)
    }
}

#[test]
fn wide_and_scaled_factorizations_are_exact_products() {
    key_variants(
        r#"P("x^2-2").factored("reals")"#,
        &[r"(x+\sqrt{2})(x-\sqrt{2})", "(x-√2)(√2+x)"],
        &["x²-2", "(x-√2)²", "(x-1.414)(x+1.414)", "(x-√2)(x+√2)+0"],
    );
    key_variants(
        r#"P("x^2+4").factored("complex")"#,
        &["(x-2i)(x+2i)", "(2i+x)(-2i+x)"],
        &["(x+2)(x-2)", "x^2+4", "(x+2i)^2"],
    );
    key_variants(
        r#"P("x^2+4").factored("reals")"#,
        &["x^2+4"],
        &["(x-2i)(x+2i)"],
    );
    key_variants(
        r#"P("x^4+1").factored("reals")"#,
        &["(x²-√2x+1)(x²+√2x+1)"],
        &["x^4+1", "(x²-√2x-1)(x²+√2x-1)"],
    );
    key_variants(
        r#"P("x^4-4").factored("reals")"#,
        &["(x²+2)(x-√2)(x+√2)"],
        &["(x²+2)(x²-2)"],
    );
    key_variants(
        r#"P("x^3-8").factored("complex")"#,
        &["(x-2)(x+1-√3i)(x+1+√3i)"],
        &["(x-2)(x²+2x+4)"],
    );
    key_variants(
        r#"(2*PI*P("r^2+rh")).factored()"#,
        &["2πr(r+h)", "(h+r)*2πr"],
        &["2πr²+2πrh", "2r(r+h)", "2π(r²+rh)"],
    );
    key_variants(
        r#"(P("x^2-y^2")*root(3)/4).factored()"#,
        &[r"\frac{\sqrt{3}}{4}(x+y)(x-y)"],
        &["√3(x²-y²)/4", "√3(x-y)²/4"],
    );
    key_variants(
        r#"(3*PI*P("x^4-4x^2+4")).factored("reals")"#,
        &["3π(x+√2)^2(x-√2)^2"],
        &["3π(x²-2)^2", "π(x-√2)^2(x+√2)^2"],
    );
    key_variants(
        r#"(PI*P("x^2-1")).factored("gcf")"#,
        &["π(x^2-1)"],
        &["π(x+1)(x-1)"],
    );
    for src in [
        r#"P("xy+1").factored("reals")"#,
        r#"P("x").factored("wrong")"#,
        r#"P("x^5-x+1").factored("complex")"#,
    ] {
        reject(src)
    }
}

#[test]
fn variable_names_symbolic_components_and_equalities() {
    for (src, want) in [
        (r#"P("2y+x").letters()"#, "x, y"),
        (r#"P("x+2").div(P("y-1")).letters()"#, "x, y"),
        (r#"sin(P("2t")).letters()"#, "t"),
        (
            r#"P("x+1").div(P("x-1")).eq(P("2x+2").div(P("2x-2")))"#,
            "true",
        ),
        (
            r#"P("x+1").div(P("x-1")).eq(P("x+2").div(P("x-1")))"#,
            "false",
        ),
        (r#"P("x^2-1").div(P("x-1")).eq(P("x+1"))"#, "false"),
        (r#"sin(P("x+x")).eq(sin(P("2x")))"#, "true"),
        (r#"sin(P("x")).top()"#, r"\sin x"),
        (r#"sin(P("x")).bottom()"#, "1"),
        (r#"sin(P("x")).div(P("x")).bottom()"#, "x"),
        (r#"sin(P("x")).div(P("x")).top()"#, r"\sin x"),
        (r#"(1+1/sin(P("x"))).bottom()"#, r"\sin x"),
    ] {
        answer(src, want)
    }
}

#[test]
fn integrals_of_rational_functions_check_the_entire_interval() {
    for (src, want) in [
        (r#"P(1).div(P("x")).integral(1,2).eq(ln(2))"#, "true"),
        (r#"P(1).div(P("x")).integral(-2,-1).eq(-ln(2))"#, "true"),
        (r#"P(1).div(P("x")).integral(2,1).eq(-ln(2))"#, "true"),
        (
            r#"P("x^2+1").div(P("x")).integral(1,2).eq(3/2+ln(2))"#,
            "true",
        ),
        (r#"P("2x").div(P("x^2+1")).integral(0,2).eq(ln(5))"#, "true"),
        (r#"P(1).div(P("x^2+1")).integral(0,1).eq(PI/4)"#, "true"),
        (r#"P(1).div(P("x^2")).integral(1,4)"#, "3/4"),
        (
            r#"P(1).div(P("x^2-1")).integral(2,3).eq(ln(3/2)/2)"#,
            "true",
        ),
    ] {
        answer(src, want)
    }
    for src in [
        r#"P(1).div(P("x")).integral(-1,1)"#,
        r#"P(1).div(P("x")).integral(0,2)"#,
        r#"P(1).div(P("x-2")).integral(3,1)"#,
        r#"P("2x").div(P("x^2-1")).integral(-2,2)"#,
        r#"P("x^2-1").div(P("x-1")).integral(0,2)"#,
        r#"P(1).div(P("x-2")).integral(2,2)"#,
    ] {
        reject(src)
    }
}

#[test]
fn translations_and_inequality_membership() {
    for (src, want) in [
        (r#"Point(1,2).add(Vector(3,4))"#, "(4, 6)"),
        (r#"Point(1,2,3).sub(Vector(1,3,5))"#, "(0, -1, -2)"),
        (
            r#"Inequality(P("y"),"<=",P("2x+1")).has(Point(3,7))"#,
            "true",
        ),
        (
            r#"Inequality(P("y"),"<",P("2x+1")).has(Point(3,7))"#,
            "false",
        ),
        (r#"Inequality(P("x"),">",2).has(root(5))"#, "true"),
        (
            r#"Inequality(P("x^2+y^2"),"<=",25).has(record("x",3,"y",4))"#,
            "true",
        ),
        (
            r#"Inequality(P("x^2+y^2"),"<=",25).has(Point(3,root(17)))"#,
            "false",
        ),
        (r#"Inequality(P("x+y+z"),">",3).has(Point(0,1,3))"#, "true"),
    ] {
        answer(src, want)
    }
    for src in [
        r#"Inequality(P("y"),"<",P("x")).has(2)"#,
        r#"Inequality(P("y"),"<",P("x")).has(record("x",2,"z",4))"#,
        r#"Inequality(P("x"),">",2).has(Point(1,2))"#,
        r#"Point(1,2,3).add(Vector(1,2))"#,
    ] {
        reject(src)
    }
}

#[test]
fn elementary_slopes_respect_the_named_variable_and_the_real_domain() {
    for (src, y) in [
        (r#"sin(P("x")).derivative("x").at(0)"#, "1"),
        (r#"sin(P("x")).derivative("y")"#, "0"),
        (r#"atan(P("x")).derivative().at(2)"#, "1/5"),
        (r#"asin(P("3x")).derivative().at(0)"#, "3"),
        (r#"acos(P("3x")).derivative().at(0)"#, "-3"),
        (r#"abs(P("2x-4")).derivative().at(1)"#, "-2"),
        (r#"abs(P("2x-4")).derivative().at(3)"#, "2"),
        (r#"log(P("x"),3).derivative().at(5)*ln(3)"#, "1/5"),
        (
            r#"exp(P("xt")).derivative("x").at(record("x",0,"t",2))"#,
            "2",
        ),
        (r#"(sin(P("x"))+P("t")).derivative("t")"#, "1"),
        (r#"(sin(P("x"))+P("t")).derivative("x").at(0)"#, "1"),
        (
            r#"sin(P("xt")).derivative("x").derivative("t").at(record("x",0,"t",3))"#,
            "1",
        ),
        (r#"root(P("x"),3).derivative().at(-8)"#, "1/12"),
    ] {
        answer(src, y)
    }
    for expr in [
        r#"abs(P("2x-4")).derivative().at(2)"#,
        r#"asin(P("x")).derivative().at(1)"#,
        r#"acos(P("x")).derivative().at(2)"#,
        r#"sin(P("xt")).derivative()"#,
        r#"exp(P("x")).derivative("xy")"#,
        r#"derivative(ln(P("x")),-1)"#,
        r#"derivative(sin(P("x"))+P("t"),1)"#,
    ] {
        reject(expr)
    }
}

#[test]
fn definite_integrals_never_merge_different_parameters() {
    for expr in [
        r#"integral(sin(P("x"))+P("t"),0,PI)"#,
        r#"integral(exp(P("x"))*cos(P("t")),0,1)"#,
        r#"limit(sin(P("x"))+P("t"),0)"#,
        r#"limit(sin(P("x"))/P("t"),0)"#,
        r#"(sin(P("x"))+P("t")).integral()"#,
        r#"sin(P("x")).integral(0,1,"xt")"#,
    ] {
        reject(expr)
    }
    answer(r#"sin(P("x")).integral(0,PI,"x")"#, "2");
    answer(
        r#"(sin(P("x"))+P("t")).integral(0,PI,"x").at(2)"#,
        r"2 + 2π",
    );
    answer(r#"(exp(P("x"))*P("t")).integral(0,ln(2),"x").at(3)"#, "3");
    answer(r#"(P("xt")*2).integral(0,3,"x").at(5)"#, "45");
    key_variants(
        r#"cos(P("x")).integral("x")"#,
        &["sin x+C", "sin(x) + c"],
        &["cos x+C", "sin(x)"],
    );
}

#[test]
fn exact_elementary_identities_keep_exclusions_and_never_join_tokens() {
    for src in [
        r#"(sin(P("x"))^2+cos(P("x"))^2).eq(1)"#,
        r#"sin(P("x")).eq(cos(P("x")-PI/2))"#,
        r#"sin(P("2x")).eq(2*sin(P("x"))*cos(P("x")))"#,
        r#"cos(P("2x")).eq(1-2*sin(P("x"))^2)"#,
        r#"tan(P("x")).eq(sin(P("x"))/cos(P("x")))"#,
        r#"exp(P("x")/2).pow(2).eq(exp(P("x")))"#,
        r#"exp(P("x")+P("t")).eq(exp(P("x"))*exp(P("t")))"#,
        r#"log(P("x"),3).eq(ln(P("x"))/ln(3))"#,
        r#"(sin(P("x"))*P("x")).derivative().eq(cos(P("x"))*P("x")+sin(P("x")))"#,
    ] {
        answer(src, "true")
    }
    for src in [
        r#"sin(P("x")).eq(cos(P("x")+PI/2))"#,
        r#"sin(P("x")).eq(sin(P("x"))+P("x")/10^50)"#,
        r#"sin(P("x")).eq(sin(P("x"))*P("x")/P("x"))"#,
        r#"sin(P("x")).eq(sin(P("x"))+0*ln(P("x")))"#,
        r#"sqrt(P("x")^2).eq(P("x"))"#,
        r#"exp(P("x")).eq(exp(P("x"))+P("x")/10^50)"#,
    ] {
        assert!(
            !matches!(run(src,None,None),Ok(v) if v.value==math_engine_core::Value::Bool(true)),
            "accepted {src}"
        )
    }
    key_variants(
        r#"sin(P("x"))*P("y")"#,
        &["y sin(x)", r"\sin(x) \cdot y", r"y\sin x"],
        &[
            "sin(xy)",
            "sin xy",
            "sin x y",
            "sin(x+y)",
            "sin(x)*y*x/x",
            "y*sin(x)+0/t",
        ],
    );
    key_variants(
        r#"asin(P("x"))"#,
        &["arcsin(x)", r"\sin^{-1}x"],
        &["1/sin(x)", "sin(x)^-1"],
    );
    key_variants(
        r#"cos(P("x^20"))"#,
        &[r"\cos (x^{20})", "cos(x^20)"],
        &[
            "cos(x^{2}0)",
            "cos(x^2 0)",
            "cos(x²0)",
            "cos(x)²⁰",
            "cos(x^2)",
        ],
    );
    key_variants(
        r#"exp(P("3x")).derivative()"#,
        &["3e^{3x}", "3 exp(3x)", "3*exp(x*3)"],
        &["e^{3x}", "3 exp(x)", "3e^3 x", "3exp(x*3+1/10^45)"],
    );
    key_variants(
        r#"(P("x")^2*sin(P("x"))).derivative()"#,
        &[r"2x\sin x + x^2\cos x", "x*(2sin(x)+x*cos(x))"],
        &["2x*sin(x)+x*cos(x)", "x(2sin(x)+x*cos(x))+0/x"],
    );
    key_variants(
        r#"asin(P("x")).derivative()"#,
        &["1/sqrt(1-x^2)", r"\frac{1}{\sqrt{1-x^2}}"],
        &["1/sqrt(1+x^2)", "1/(1-x^2)"],
    );
    key_variants(
        r#"cos(P("x")).mul(P("y")+P("z"))"#,
        &["(z+y)*cos(x)", "cos(x)*(y+z)"],
        &["cos(x)*y+z"],
    );
}

#[test]
fn principal_root_allows_a_positive_constant_in_front() {
    key_variants(
        r#"Equation(P("A"),36*PI*P("r^2")).solvedFor("r")"#,
        &[
            r"r=\frac{1}{6}\sqrt{\frac{A}{\pi}}",
            "r=√(A/π)/6",
            "r=1/6√(A/π)",
        ],
        &["r=-1/6√(A/π)", "r=1/36√(A/π)", "r=√(A/π)*A/(6A)"],
    );
}

#[test]
fn fractional_powers_and_radian_constants_keep_their_real_domain() {
    for (src, key) in [
        (r#"P("x").pow(2/3).at(-8)"#, "4"),
        (
            r#"P("x").div(P("y")).pow(F(1,2)).at(record("x",-4,"y",-1))"#,
            "2",
        ),
        (r#"pow(P("x"),-1/2).at(4)"#, "1/2"),
        (r#"P("x").pow(3/2).derivative().at(4)"#, "3"),
        (r#"(P("x")^(5/3)).at(-8)"#, "-32"),
        (r#"(P("x")^(-4/3)).at(-8)"#, "1/16"),
        (r#"(P("x")^(-4/3)).derivative().at(-1)"#, "4/3"),
        (r#"((P("x")+P("y"))^(1/2)).at(record("x",4,"y",5))"#, "3"),
        (
            r#"rounded(derivative(sin(P("x"))*P("x"),2),0.001)"#,
            "77/1000",
        ),
        (r#"round(cos(P("t")).at(-2),5)"#, "-8323/20000"),
        (r#"round(sin(P("t")).at(7),5)"#, "65699/100000"),
        (r#"rounded(tan(P("x")).at(1),0.00001)"#, "155741/100000"),
        (r#"rounded(cos(P("x")).at(PI/7),0.00001)"#, "90097/100000"),
    ] {
        answer(src, key)
    }
    key_variants(
        r#"Equation(atan(P("x")),1).solvedFor("x")"#,
        &["x=tan(1)", r"x=\tan 1"],
        &["x=tan(2)", "x=1"],
    );
    for src in [
        r#"P("x").pow(1/2).at(-1)"#,
        r#"P("x").pow(-1/3).at(0)"#,
        r#"P("x").pow(2/3).derivative().at(0)"#,
        r#"P("x").pow(2/99999)"#,
        r#"round(cos(P("x")),4)"#,
        r#"tan(P("x")).at(PI/2)"#,
        r#"csc(P("x")).at(0)"#,
    ] {
        reject(src)
    }
}

#[test]
fn bound_variables_in_elementary_sums_and_integrals() {
    answer(r#"Integral(sin(P("x")),"x",0,PI).value()"#, "2");
    answer(r#"Sigma(2^P("k"),"k",0,5).value()"#, "63");
    answer(r#"sigma(P(1)/(2^P("n")),"n",1,"inf")"#, "1");
    answer(r#"sigma(3/(2^P("n")),"n",2,"inf")"#, "3/2");
    key_variants(
        r#"Integral(sin(P("x")),"x",0,PI)"#,
        &[r"\int_{0}^{\pi} \sin t\, dt", "∫_0^π sin(x) dx"],
        &[
            r"\int_{0}^{\pi} \cos x dx",
            "∫_0^π sin(x) dt",
            "∫_1^π sin(t) dt",
        ],
    );
    key_variants(
        r#"Sigma(2^P("k"),"k",0,5)"#,
        &[r"\sum_{j=0}^5 2^j", r"\sum_{j=1}^{6} 2^{j-1}"],
        &[r"\sum_{j=0}^5 2^k", r"\sum_{j=1}^6 2^j", "63"],
    );
    key_variants(
        r#"sigma(P("a")*P("r")^P("k"),"k",0,P("n-1"))"#,
        &[r"\frac{a(r^n-1)}{r-1}", r"\frac{a(1-r^n)}{1-r}"],
        &[r"\frac{a(r^n-1)}{r+1}", r"\frac{a(r^{n-1}-1)}{r-1}"],
    );
    for src in [
        r#"Integral(sin(P("t")),"x",0,PI)"#,
        r#"Integral(sin(P("x")),"x",0,P("x"))"#,
        r#"Sigma(2^P("k"),"k",0,PI)"#,
        r#"sigma(1/(0^P("k")),"k",1,"inf")"#,
        r#"sigma(1/((1/2)^P("k")),"k",1,"inf")"#,
        r#"sigma(P("r")^P("k"),"k",0,"inf")"#,
        r#"sigma(P("k")^P("k"),"k",0,P("n"))"#,
    ] {
        reject(src)
    }
}

#[test]
fn elementary_antiderivatives_use_substitution_and_parts() {
    for (f, keys) in [
        (
            r#"P("x")*exp(P("x"))"#,
            vec!["xe^x-e^x+C", "exp(x)*(x-1)+K"],
        ),
        (r#"P("x")*cos(P("x"))"#, vec!["x sin(x)+cos(x)+C"]),
        (r#"ln(P("x"))"#, vec!["x ln(x)-x+C"]),
        (r#"sqrt(P("x"))"#, vec!["2/3*x*sqrt(x)+C"]),
        (r#"sin(P("x"))^2"#, vec!["x/2-sin(x)*cos(x)/2+C"]),
        (r#"cos(P("x"))^2"#, vec!["x/2+sin(x)*cos(x)/2+C"]),
        (r#"sec(P("3x"))^2"#, vec!["tan(3x)/3+C"]),
        (r#"2*P("x")*exp(P("x^2"))"#, vec!["exp(x^2)+C"]),
        (r#"P("x")*exp(P("x^2"))"#, vec!["exp(x^2)/2+C"]),
        (r#"2^P("x")"#, vec!["2^x/ln(2)+C"]),
        (r#"tan(P("x"))"#, vec!["-ln|cos(x)|+C"]),
        (r#"ln(P("x"))/P("x")"#, vec!["ln(x)^2/2+C"]),
        (r#"1/(P("x")*ln(P("x")))"#, vec!["ln|ln(x)|+C"]),
        (r#"exp(P("x"))/(exp(P("x"))+1)"#, vec!["ln(exp(x)+1)+K"]),
        (r#"P("x")/sqrt(P("x^2+2"))"#, vec!["sqrt(x^2+2)+C"]),
    ] {
        key_variants(&format!("({f}).integral()"), &keys, &["x^3+C", "C"]);
    }
    for f in [
        r#"exp(P("x^2"))"#,
        r#"P("x")*sin(P("x^3"))"#,
        r#"1/ln(P("x"))"#,
    ] {
        reject(&format!("({f}).integral()"))
    }
}

#[test]
fn rational_partial_fractions_are_exact() {
    for (f, answer) in [
        (r#"1/P("x")"#, "ln|x|+C"),
        (r#"3/P("2x+1")"#, "3/2*ln|2x+1|+C"),
        (r#"1/P("x^2+1")"#, "arctan(x)+C"),
        (r#"P("x")/P("x^2+1")"#, "ln(x^2+1)/2+C"),
        (r#"1/P("x^2-1")"#, "ln|x-1|/2-ln|x+1|/2+C"),
        (r#"1/P("x^3+x")"#, "ln|x|-ln(x^2+1)/2+C"),
        (r#"1/P("x^3+x^2")"#, "ln|x+1|-1/x-ln|x|+C"),
        (
            r#"P("x+3")/P("x^2+2x+5")"#,
            "arctan((x+1)/2)+ln(x^2+2x+5)/2+C",
        ),
    ] {
        key_variants(
            &format!("({f}).integral()"),
            &[answer],
            &["ln|x|+1/x+C", "x+C"],
        )
    }
}

#[test]
fn fundamental_theorem_requires_a_valid_interval_and_a_finite_answer() {
    for (src, v) in [
        (r#"Integral(1/P("x"),"x",1,E).value()"#, "1"),
        (r#"(P("x")*exp(P("x"))).integral(0,1)"#, "1"),
        (r#"sqrt(P("x")).integral(0,4)"#, "16/3"),
        (r#"(sec(P("x"))^2).integral(0,PI/4)"#, "1"),
        (r#"(1/P("x^2")).integral(1,"inf")"#, "1"),
        (r#"(1/P("x^2")).integral("-inf",-2)"#, "1/2"),
        (r#"exp(P("-x")).integral(0,"inf")"#, "1"),
        (r#"(4/P("x^2+1")).integral(0,"inf")/PI"#, "2"),
        (r#"ln(P("x")).integral(0,1)"#, "-1"),
        (r#"ln(P("x")).integral(1,0)"#, "1"),
        (r#"(1/sqrt(P("x"))).integral(0,4)"#, "4"),
        (r#"(P("x")^(3/2)).integral(0,4)"#, "64/5"),
        (r#"(1/P("x^2-2x+1")).integral(2,7)"#, "5/6"),
    ] {
        answer(src, v)
    }
    for src in [
        r#"(1/P("x^2")).integral(-1,1)"#,
        r#"(1/P("x^2-2x+1")).integral(0,7)"#,
        r#"(sec(P("x"))^2).integral(0,2)"#,
        r#"(sec(P("3x"))^2-P("x")/P("x^2+3")).integral(1/2,5/4)"#,
        r#"(1/P("x")).integral(1,"inf")"#,
        r#"exp(P("x")).integral(0,"inf")"#,
        r#"(1/P("x^2")).integral(-1,"inf")"#,
        r#"(1/sqrt(P("x"))).integral(-1,4)"#,
        r#"ln(P("x")).integral(-1,1)"#,
        r#"(1/P("x")).integral(-1,E)"#,
    ] {
        reject(src)
    }
}

#[test]
fn parameterized_integrals_do_not_hide_a_pole() {
    reject(r#"(1/P("x")+P("t")).integral(-1,1,"x")"#);
    reject(r#"(P("t")*(sec(P("x"))^2)).integral(0,2,"x")"#);
    reject(r#"(1/P("x")+sin(P("t"))).integral(-1,1,"x")"#);
    answer(
        r#"(P("t")*(sec(P("x"))^2)).integral(0,PI/4,"x").at(3)"#,
        "3",
    );
    answer(r#"(1/P("x")+sin(P("t"))).integral(1,E,"x").at(0)"#, "1");
}

#[test]
fn typed_limits_and_primitive_families_preserve_their_meaning() {
    key_variants(r#"limit(1/P("x"),0,"right")"#, &["∞", "+∞", r"\infty", "infinity"], &["-∞", "DNE", "0", "∞+1"]);
    key_variants(r#"limit(1/P("x"),0,"left")"#, &["-∞", "−infinity", r"-\infty"], &["∞", "DNE", "0"]);
    key_variants(r#"limit(1/P("x"),0)"#, &["does not exist", "DNE", "no existe"], &["∞", "-∞", "0"]);
    key_variants(r#"cos(P("x")).integral()"#, &["sin(x)+C", "K + sin x", "sin(x)+4+C", "C - (-sin(x)+1)"],
                 &["sin(x)", "sin(x)+2", "sin(x)+x+C","sin(x)+0/x+C","sin(2x)+C","sin(x)+C+K"]);
    key_variants(r#"(2*sin(P("x"))*cos(P("x"))).derivative()"#, &["2*cos(2x)"], &["2*cos(2x)+1"]);
}

#[test]
fn logarithms_preserve_domains_under_positive_scaling() {
    key_variants(r#"ln(P("x")*E)"#, &["ln(x)+1","ln(x*e)"], &["ln(x)","ln(x)+1+1/(x-1)-1/(x-1)"]);
    key_variants(r#"ln(P("-6x"))"#,&["ln(-x)+ln(6)"], &["ln(x)+ln(6)","ln(6x)"]);
    key_variants(r#"(P("x")*ln(P("x"))-P("x")).derivative()"#, &["ln(x)"], &["ln(-x)", "ln(x)+1/(x-1)-1/(x-1)"]);
    // ln(x^2) is 2 ln|x|. x·x under the log is left to multiply, whatever its domain.
    key_variants(r#"ln(P("x^2"))"#, &["ln(x^2)", r"2\ln|x|"], &["2*ln(x)", "ln(x)", "ln(x*x)"]);
    // The hole at 0 that x/x makes, ln x has already: the domain is the same, and x/x is still left to cancel.
    key_variants(r#"ln(P("x"))"#, &["ln(x)"], &["ln(x/x)", "ln(x+1)", "ln(x)+x/x-1"]);
    // ln(x/x) is 0 away from 0, and no finished writing has that domain.
    key_variants(r#"ln(P("x")/P("x"))"#, &[], &["0", "ln(1)", "ln(x/x)"]);
}

#[test]
fn select_interval_and_claim_constant_rhs_align_variables() {
    answer(r#"select([45, 55, 65], Interval(50, 60, "[]"))"#, "55");
    answer(r#"select([50, 55, 60], Interval(50, 60, "()"))"#, "55");
    answer(r#"select([50, 55, 60], Interval(50, 60, "[)"))"#, "50, 55");
    answer(r#"select([-2, 0, 3], Interval(0, "inf", "()"))"#, "3");
    answer(r#"claim(P("1 - p"), "<", P(1/2), Interval(1/2, 1, "()"))"#, "always");
    answer(r#"claim(P("1 - p"), ">", P(1/2), Interval(1/2, 1, "()"))"#, "never");
    answer(r#"claim(P(1/2), ">", P("1 - p"), Interval(1/2, 1, "()"))"#, "always");
}

#[test]
fn exact_vectors_and_repeating_pi_scaling() {
    key_variants(
        r#"Vector(-10 * cos(PI/3), 10 * sin(PI/3))"#,
        &[r"\langle -5, 5\sqrt{3} \rangle", "⟨-5, 5√3⟩", "<-5, 5√3>", r"(-5, 5\sqrt{3})"],
        &["<5√3, -5>", "<-5, 5>", "<-5, 5√2>"],
    );
    answer(r#"Vector(-5, 5 * sqrt(3)).length()"#, "10");
    answer(r#"Vector(-5, 5 * sqrt(3)).x"#, "-5");
    answer(r#"Vector(-5, 5 * sqrt(3)).y"#, "5√3");
    answer(r#"Vector(-5, 5 * sqrt(3)).add(Vector(5, -5 * sqrt(3)))"#, "<0, 0>");
    answer(r#"Vector(1, sqrt(3)).dot(Vector(2, sqrt(3)))"#, "5");
    answer(r#"Vector(1, 0, sqrt(2)).cross(Vector(0, 1, 0))"#, "⟨-√2, 0, 1⟩");
    answer(r#"acos.all(-1/2).div(PI/6).within(0, 12)"#, "4, 8");
    key_variants(
        r#"acos.all(-1/2).div(PI/6).mul(PI/6).within(0, 2 * PI)"#,
        &[r"\frac{2\pi}{3}, \frac{4\pi}{3}", r"2\pi/3, 4\pi/3"],
        &[r"\frac{\pi}{3}, \frac{5\pi}{3}"],
    );
}

#[test]
fn factored_exact_log_sums_and_ascii_pi_keys() {
    key_variants(
        r#"4 * ln(2) + 4"#,
        &[r"4(\ln 2 + 1)", r"4(1 + \ln 2)", r"4 + 4\ln 2", r"4\ln(2) + 4"],
        &[r"2(2\ln 2 + 2)", r"4(\ln 2 + 1)^2", r"4\ln 2 + 3"],
    );
    key_variants(
        r#"6 * sqrt(2) - 6"#,
        &[r"6(\sqrt{2} - 1)", r"6\sqrt{2} - 6"],
        &[r"3(2\sqrt{2} - 2)", r"(1 + \sqrt{2})(1 - \sqrt{2})", r"(\sqrt{2} + 1)^2"],
    );
    key_variants(
        r#"(ln(2) + 1) / 2"#,
        &[r"\frac{1}{2}(\ln 2 + 1)", r"\frac{\ln 2 + 1}{2}"],
        &[r"2(3 + 4)"],
    );
    key_variants(
        r#"Point(6, 2 * PI / 3)"#,
        &[r"(6, 2\pi/3)", "(6, 2pi/3)", "(6, 2π/3)", r"\left(6, \frac{2\pi}{3}\right)"],
        &["(2pi/3, 6)", "(6, pi/3)"],
    );
}

#[test]
fn a_cut_is_read_from_the_picture_of_the_solid() {
    let drawn = |figure: serde_json::Value, src: &str| run(src, Some(&figure), None).map(|out| out.value.to_string());
    for (figure, want) in [
        (serde_json::json!({"solid": "pyramid", "sides": 6, "base": 4, "height": 9, "cut": "parallel"}), "hexagon"),
        (serde_json::json!({"solid": "pyramid", "base": [8, 6], "height": 4, "cut": "parallel"}), "rectangle"),
        (serde_json::json!({"solid": "pyramid", "base": [6, 6], "height": 4, "cut": "parallel"}), "square"),
        (serde_json::json!({"solid": "pyramid", "base": 6, "height": 7, "cut": "parallel"}), "square"),
        (serde_json::json!({"solid": "pyramid", "base": 6, "height": 4, "cut": "perpendicular"}), "triangle"),
        (serde_json::json!({"solid": "pyramid", "sides": 7, "base": 2, "height": 5, "cut": "parallel"}), "heptagon"),
        (serde_json::json!({"solid": "prism", "trapezoid": [8, 4, 3], "length": 10, "cut": "parallel"}), "trapezoid"),
        (serde_json::json!({"solid": "prism", "triangle": [6, 5, 5], "length": 10, "cut": "parallel"}), "triangle"),
        (serde_json::json!({"solid": "prism", "sides": 5, "base": 3, "height": 8, "cut": "perpendicular"}), "rectangle"),
        (serde_json::json!({"solid": "prism", "sides": 4, "base": 3, "height": 8, "cut": "parallel"}), "square"),
        (serde_json::json!({"box": [4, 3, 2], "cut": "parallel"}), "rectangle"),
        (serde_json::json!({"solid": "cone", "radius": 4, "height": 9, "cut": "parallel"}), "circle"),
        (serde_json::json!({"solid": "frustum", "radius": 5, "top": 3, "height": 6, "cut": "perpendicular"}), "trapezoid"),
    ] {
        assert_eq!(drawn(figure.clone(), "cut(figure)").unwrap(), want, "{figure}");
    }
    let hexagon = serde_json::json!({"solid": "pyramid", "sides": 6, "base": 4, "height": 9, "cut": "parallel"});
    assert_eq!(drawn(hexagon, r#"cut(figure, "es")"#).unwrap(), "hexágono");
    // A picture with no cut, a cut the solid leaves no one shape for, and a solid named with no cut are refused.
    let no_cut = drawn(serde_json::json!({"solid": "cone", "radius": 3, "height": 4}), "cut(figure)").unwrap_err().to_string();
    assert!(no_cut.contains("this picture has no cut"), "{no_cut}");
    assert!(drawn(serde_json::json!({"solid": "pyramid", "base": 6, "height": 7, "cut": "slanted"}), "cut(figure)").is_err());
    reject(r#"cut("cone")"#);
}

#[test]
fn a_claim_in_several_letters_is_decided_exactly_or_refused() {
    for (src, want) in [
        (r#"claim(P("(a + b)^2"), "=", P("a^2 + b^2"))"#, "sometimes"),
        (r#"claim(P("(a + b)^2"), "=", P("a^2 + 2a*b + b^2"))"#, "always"),
        (r#"claim(P("(a + b)^2"), "!=", P("a^2 + 2a*b + b^2"))"#, "never"),
        (r#"claim(P("(a + b)^2"), "=", P("a^2 + b^2"), "real", "es")"#, "a veces"),
        // A zero no whole number reaches is found where one letter runs over the line: a = 0, b = √3.
        (r#"claim(P("a^2 + b^2 - 3"), "=", 0)"#, "sometimes"),
        (r#"claim(P("a^2 + b^2"), "=", 0)"#, "sometimes"),
        (r#"claim(P("x"), "<", P("y"))"#, "sometimes"),
        // Terms that each keep one sign show every sign the sides can take.
        (r#"claim(P("a^2 + b^2 + 1"), "=", 0)"#, "never"),
        (r#"claim(P("a^2 + b^2 + 1"), ">", 0)"#, "always"),
        (r#"claim(P("a^2 + b^2"), ">=", 0)"#, "always"),
        (r#"claim(P("-a^4 - b^2 - 2"), "<", 0, "integer")"#, "always"),
        (r#"claim(P("a*b"), ">=", 0, "nonnegative")"#, "always"),
        (r#"claim(P("a*b + 1"), "<=", 0, "whole")"#, "never"),
    ] {
        answer(src, want);
    }
    // No case found either way, and nothing to prove it: refused, not guessed.
    let refused = run(r#"claim(P("a^2 - 2b^2"), "=", 0, "counting")"#, None, None).unwrap_err().to_string();
    assert!(refused.contains("In a and b, the claim is false in every case tried"), "{refused}");
    reject(r#"claim(P("(a^2 - 2)^2 + (b^2 - 2)^2"), "=", 0)"#);
}

#[test]
fn a_check_reads_the_picture_with_the_given_numbers_written_in() {
    let figure = serde_json::json!({"shape": [[0, 0], [8, 0], [8, 7], [0, 7]], "sides": ["{given.long} cm", "{given.wide} cm", "{kept.around} around", "{given.tall}"], "side": "{given.long}"});
    let given = serde_json::json!({"long": 8, "wide": "7 1/2", "big": 12000});
    let read = |src: &str| run(src, Some(&figure), Some(&given)).unwrap().value.to_string();
    assert_eq!(read("figure.sides[0]"), "8 cm");
    assert_eq!(read("figure.sides[1]"), "7 1/2 cm");
    // A place a check keeps, or one the given has no number for, is left for the page to report.
    assert_eq!(read("figure.sides[2]"), "{kept.around} around");
    assert_eq!(read("figure.sides[3]"), "{given.tall}");
    // A setting that is a place alone is the number itself.
    assert_eq!(read("figure.side * 2"), "16");
    assert_eq!(read(r#"F(split(figure.sides[0], " ")[0]) * 7"#), "56");
    let big = serde_json::json!({"label": "{given.big} people"});
    assert_eq!(run("figure.label", Some(&big), Some(&given)).unwrap().value.to_string(), "12,000 people");
}

#[test]
fn a_kept_point_is_math_and_kept_words_are_words_in_math() {
    let out = run(
        "let a = Point(1, 2)\nlet b = Point(5, 4)\nkeep(\"middle\", a.midpoint(b))\nkeep(\"left\", Time(\"3:05 p.m.\"))\nkeep(\"n\", 30)\na.slope(b)",
        None,
        None,
    )
    .unwrap();
    let kept = |name: &str| {
        let k = out.kept.get(name).unwrap();
        (k.formatted.clone(), k.tex.clone(), k.math)
    };
    assert_eq!(kept("middle"), ("(3, 3)".into(), "(3, 3)".into(), true));
    assert_eq!(kept("left"), ("3:05 p.m.".into(), r"\text{3:05 p.m.}".into(), false));
    assert_eq!(kept("n"), ("30".into(), "30".into(), false));
}
