//! Adversarial tests for the generic certificate boundary, independent Sturm root
//! certificate checker, and `RealRoot` deserialization boundary.
use math_engine_core::{
    certify_real_roots, Poly, Rational as Q, RealRoot, RootBracket, SturmRootCertificate,
    SturmStep,
};

fn q(n: i64) -> Q {
    Q::from_i64(n)
}

fn qr(n: i64, d: i64) -> Q {
    Q::from_ratio(n, d).unwrap()
}

fn poly(var: char, ascending: &[i64]) -> Poly {
    Poly::new(var, ascending.iter().copied().map(q).collect())
}

fn cubic_cert() -> SturmRootCertificate {
    // x^3 - 3x + 1 (ascending: [1, -3, 0, 1])
    certify_real_roots(&poly('x', &[1, -3, 0, 1])).unwrap()
}

fn roundtrip_witness(cert: &SturmRootCertificate) -> serde_json::Value {
    serde_json::to_value(cert).unwrap()
}

fn assert_rejected(val: serde_json::Value, marker: &str) {
    let err = serde_json::from_value::<SturmRootCertificate>(val)
        .expect_err(&format!("expected rejection containing {marker:?}"));
    let msg = err.to_string();
    assert!(
        msg.contains(marker),
        "expected error containing {marker:?}, got: {msg}"
    );
}

#[test]
fn valid_certificates_replay_across_families() {
    let cases = [
        poly('x', &[1, -3, 0, 1]),          // x^3 - 3x + 1 -> 3 irrational roots
        poly('x', &[-1, 3, 0, -1]),         // -(x^3 - 3x + 1) -> negative leading
        poly('x', &[-2, -3, 0, 1]),         // x^3 - 3x - 2 -> {-1, 2}
        poly('x', &[2, -3, 0, 1]),          // x^3 - 3x + 2 -> {-2, 1}
        poly('x', &[3, -3, 0, 1]),          // x^3 - 3x + 3 -> 1 root in (-3, -2)
        poly('x', &[1, 0, 0, 0, 1]),        // x^4 + 1 -> 0 real roots
        poly('x', &[-3, 2]),                // 2x - 3 -> exact rational 3/2
        poly('t', &[1, -3, 0, 1]),          // alternate variable 't'
    ];
    for p in cases {
        let cert = certify_real_roots(&p).unwrap();
        let json = serde_json::to_string(&cert).unwrap();
        let replayed: SturmRootCertificate = serde_json::from_str(&json).unwrap();
        assert_eq!(replayed.value(), cert.value());
        assert_eq!(replayed.family(), "algebraic_roots.sturm.v1");
        assert_eq!(replayed.version(), 1);
        assert_eq!(replayed.checker(), "check_sturm_roots");
    }

    // Repeated cubic squared: (x^3 - 3x + 1)^2 deduplicates to 3 roots.
    let p = poly('x', &[1, -3, 0, 1]);
    let p_sq = p.mul(&p).unwrap();
    let cert_sq = certify_real_roots(&p_sq).unwrap();
    assert_eq!(cert_sq.value().total_roots(), 3);
    assert_eq!(cert_sq.value().intervals().len(), 3);
    let json_sq = serde_json::to_string(&cert_sq).unwrap();
    let replayed_sq: SturmRootCertificate = serde_json::from_str(&json_sq).unwrap();
    assert_eq!(replayed_sq.value().roots(), cert_sq.value().roots());

    // Mixed exact + irrational: (x - 2)(x^3 - 3x + 1).
    let mixed = poly('x', &[-2, 1]).mul(&p).unwrap();
    let cert_m = certify_real_roots(&mixed).unwrap();
    assert_eq!(cert_m.value().total_roots(), 4);
    assert!(matches!(
        cert_m.value().intervals().last(),
        Some(RootBracket::Exact { point }) if *point == q(2)
    ));
}

#[test]
fn rejects_altered_poly_sf1() {
    let cert = cubic_cert();
    let mut v = roundtrip_witness(&cert);
    // Shift poly by constant +1 so P' = G * Q' (SF2) still holds, only SF1 fails.
    let altered = poly('x', &[2, -3, 0, 1]);
    v["witness"]["poly"] = serde_json::to_value(&altered).unwrap();
    assert_rejected(v, "square-free product identity P = G * S failed");
}

#[test]
fn rejects_bad_derivative_quotient_sf2() {
    let cert = cubic_cert();
    let mut v = roundtrip_witness(&cert);
    let bad_qp = poly('x', &[0, 0, 3]);
    v["witness"]["deriv_quotient"] = serde_json::to_value(&bad_qp).unwrap();
    assert_rejected(v, "square-free derivative divisibility P' = G * Q' failed");
}

#[test]
fn rejects_non_square_free_bezout_sf3() {
    let cert = cubic_cert();
    let mut v = roundtrip_witness(&cert);
    let bad_u = cert.witness().bezout_u.add(&poly('x', &[1])).unwrap();
    v["witness"]["bezout_u"] = serde_json::to_value(&bad_u).unwrap();
    assert_rejected(v, "square-free Bezout identity U*S + V*S' = 1 failed");
}

#[test]
fn rejects_non_positive_sturm_scale_st2() {
    // Flip scale and final constant sign on x^3 - 3x + 1: recurrence stays algebraically
    // valid, degree drops, and root count silently collapses from 3 to 1 unless scale > 0 is enforced.
    let cert = cubic_cert();
    let mut w = cert.witness().clone();
    let last_idx = w.sturm_steps.len() - 1;
    w.sturm_steps[last_idx].scale = -w.sturm_steps[last_idx].scale.clone();
    let chain_last = w.sturm_chain.len() - 1;
    w.sturm_chain[chain_last] = w.sturm_chain[chain_last].neg();
    w.total_roots = 1;
    w.intervals = vec![w.intervals[0].clone()];
    let v = serde_json::json!({
        "version": cert.version(),
        "family": cert.family(),
        "checker": cert.checker(),
        "witness": w,
    });
    assert_rejected(v, "Sturm step scale must be strictly positive");
}

#[test]
fn rejects_wrong_sturm_remainder_sign_st2() {
    let cert = cubic_cert();
    let mut w = cert.witness().clone();
    w.sturm_steps[0].quotient = w.sturm_steps[0].quotient.neg();
    let v = serde_json::json!({
        "version": cert.version(),
        "family": cert.family(),
        "checker": cert.checker(),
        "witness": w,
    });
    assert_rejected(v, "Sturm signed remainder recurrence failed");
}

#[test]
fn rejects_non_decreasing_sturm_degree_st2() {
    // For x^4 + 1: p0 = x^4 + 1, p1 = 4x^3. Insert p2 = 4x^3 - 1 (same degree 3 as p1!)
    // with q0 = x/4 + 1, scale0 = 1 => q0*p1 - p2 = x^4 + 1 = p0,
    // and p3 = -1 with q1 = 1, scale1 = 1 => q1*p2 - p3 = 4x^3 = p1.
    let p0 = poly('x', &[1, 0, 0, 0, 1]);
    let cert = certify_real_roots(&p0).unwrap();
    let mut w = cert.witness().clone();
    let p1 = Poly::new('x', vec![q(0), q(0), q(0), q(4)]);
    let p2 = Poly::new('x', vec![q(-1), q(0), q(0), q(4)]);
    let p3 = poly('x', &[-1]);
    let q0 = Poly::new('x', vec![q(1), qr(1, 4)]);
    let q1 = poly('x', &[1]);
    w.sturm_chain = vec![p0, p1, p2, p3];
    w.sturm_steps = vec![
        SturmStep { quotient: q0, scale: q(1) },
        SturmStep { quotient: q1, scale: q(1) },
    ];
    let v = serde_json::json!({
        "version": cert.version(),
        "family": cert.family(),
        "checker": cert.checker(),
        "witness": w,
    });
    assert_rejected(v, "Sturm chain degree must strictly decrease");
}

#[test]
fn rejects_non_constant_sturm_end_st3() {
    let cert = cubic_cert();
    let mut w = cert.witness().clone();
    w.sturm_chain.truncate(2);
    w.sturm_steps.clear();
    let v = serde_json::json!({
        "version": cert.version(),
        "family": cert.family(),
        "checker": cert.checker(),
        "witness": w,
    });
    assert_rejected(v, "Sturm chain must terminate at a nonzero constant");
}

#[test]
fn rejects_truncated_global_bound() {
    let cert = cubic_cert();
    let mut v = roundtrip_witness(&cert);
    v["witness"]["bound"] = serde_json::to_value(q(1)).unwrap();
    assert_rejected(v, "global bound does not match infinity Sturm variations");
}

#[test]
fn rejects_opposite_signs_multi_root_interval() {
    // (-2, 2) has opposite endpoint signs for x^3 - 3x + 1 (f(-2)=-1, f(2)=3)
    // but contains ALL THREE roots, not one!
    let cert = cubic_cert();
    let mut w = cert.witness().clone();
    w.intervals[0] = RootBracket::Open { low: q(-2), high: q(2) };
    let v = serde_json::json!({
        "version": cert.version(),
        "family": cert.family(),
        "checker": cert.checker(),
        "witness": w,
    });
    assert_rejected(v, "open isolating interval does not contain strictly one root");

    // Also verify RealRoot deserialization rejects (-2, 2) directly.
    let rr_json = serde_json::json!({
        "poly": poly('x', &[1, -3, 0, 1]),
        "low": q(-2),
        "high": q(2),
    });
    let rr_err = serde_json::from_value::<RealRoot>(rr_json).unwrap_err();
    assert!(
        rr_err.to_string().contains("strictly one root"),
        "expected uniqueness rejection for RealRoot(-2, 2), got: {rr_err}"
    );
}

#[test]
fn rejects_missing_interval() {
    let cert = cubic_cert();
    let mut v = roundtrip_witness(&cert);
    v["witness"]["intervals"].as_array_mut().unwrap().pop();
    assert_rejected(v, "interval count does not match Sturm root count");
}

#[test]
fn rejects_overlapping_and_extra_intervals_and_envelope_tampering() {
    let cert = cubic_cert();

    // Extra interval.
    let mut extra = roundtrip_witness(&cert);
    let dup = extra["witness"]["intervals"][0].clone();
    extra["witness"]["intervals"].as_array_mut().unwrap().push(dup);
    assert_rejected(extra, "interval count does not match Sturm root count");

    // Same count, overlapping duplicate interval.
    let mut overlap = roundtrip_witness(&cert);
    overlap["witness"]["intervals"][1] = overlap["witness"]["intervals"][0].clone();
    assert_rejected(overlap, "not disjoint and strictly ordered");

    // Trailing zero in polynomial JSON is rejected as non-canonical.
    let mut trailing = roundtrip_witness(&cert);
    trailing["witness"]["poly"]["coeffs"].as_array_mut().unwrap().push(serde_json::json!("0"));
    assert_rejected(trailing, "not canonical");

    // Wrong version, family, checker, and unknown extra field.
    let mut bad_ver = roundtrip_witness(&cert);
    bad_ver["version"] = serde_json::json!(2);
    assert_rejected(bad_ver, "unsupported certificate version");

    let mut bad_fam = roundtrip_witness(&cert);
    bad_fam["family"] = serde_json::json!("other.v1");
    assert_rejected(bad_fam, "wrong certificate family");

    let mut bad_chk = roundtrip_witness(&cert);
    bad_chk["checker"] = serde_json::json!("trust_me");
    assert_rejected(bad_chk, "wrong certificate checker");

    let mut unknown = roundtrip_witness(&cert);
    unknown["extra"] = serde_json::json!(true);
    assert_rejected(unknown, "unknown field");

    // Degree > 16 is refused.
    let mut deg17 = vec![q(0); 18];
    deg17[0] = q(1);
    deg17[1] = q(-3);
    deg17[17] = q(1);
    let err = certify_real_roots(&Poly::new('x', deg17)).unwrap_err();
    assert!(err.to_string().contains("degree 16"), "{err}");
}

#[test]
fn certifies_even_multiplicity_and_linear_bounds_and_rejects_oversized_coeffs() {
    // P = (x^2 - 2)^2: P never changes sign, yet square-free S = x^2 - 2 does.
    let s = poly('x', &[-2, 0, 1]);
    let even_sq = s.mul(&s).unwrap();
    let cert_even = certify_real_roots(&even_sq).unwrap();
    assert_eq!(cert_even.value().total_roots(), 2);
    assert_eq!(cert_even.value().intervals().len(), 2);
    let replayed: SturmRootCertificate =
        serde_json::from_str(&serde_json::to_string(&cert_even).unwrap()).unwrap();
    assert_eq!(replayed.value(), cert_even.value());

    // Sturm::isolate_all_certified must certify original P (even_sq), not S.
    let sturm_even = math_engine_core::roots::Sturm::new(&even_sq).unwrap();
    let brackets = sturm_even.isolate_all_certified().unwrap();
    assert_eq!(brackets.len(), 2);

    // P = (x - 1)^2 -> single exact root at 1.
    let p_sq1 = poly('x', &[1, -2, 1]);
    let cert_sq1 = certify_real_roots(&p_sq1).unwrap();
    assert_eq!(cert_sq1.value().total_roots(), 1);
    assert!(matches!(
        cert_sq1.value().intervals()[0],
        RootBracket::Exact { ref point } if *point == q(1)
    ));

    // P = x^2 + 1 -> zero real roots.
    let cert_none = certify_real_roots(&poly('x', &[1, 0, 1])).unwrap();
    assert_eq!(cert_none.value().total_roots(), 0);
    assert!(cert_none.value().intervals().is_empty());

    // P = x - 2 with truncated bound B = 1 must refuse even though ±1 are nonroots.
    let lin = poly('x', &[-2, 1]);
    let cert_lin = certify_real_roots(&lin).unwrap();
    let mut bad_bound = roundtrip_witness(&cert_lin);
    bad_bound["witness"]["bound"] = serde_json::to_value(q(1)).unwrap();
    assert_rejected(bad_bound, "global bound does not match infinity Sturm variations");

    // Oversized coefficient array (len = 25 > 17) must be refused during bounded decoding.
    let mut big_coeffs = roundtrip_witness(&cert_lin);
    big_coeffs["witness"]["poly"]["coeffs"] =
        serde_json::Value::Array(vec![serde_json::json!("1"); 25]);
    assert_rejected(big_coeffs, "exceeds maximum (17)");
}
