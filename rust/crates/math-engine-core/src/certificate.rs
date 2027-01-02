//! Typed certificate boundary: untrusted search produces a versioned witness,
//! only an independent checker can construct `Certified<W>`, and deserialization
//! always replays the checker and fails closed on any mismatch or corruption.
use std::collections::BTreeMap;
use std::fmt;
use std::marker::PhantomData;

use serde::de::{self, DeserializeSeed, MapAccess, SeqAccess, Visitor};
use serde::{Deserialize, Deserializer, Serialize, Serializer};

use crate::{MathError, Poly, Rational};

pub const CERT_SCHEMA_VERSION: u32 = 1;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CertificateError {
    UnsupportedVersion(u32),
    WrongFamily { expected: &'static str, got: String },
    WrongChecker { expected: &'static str, got: String },
    CheckFailed(String),
}

impl fmt::Display for CertificateError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::UnsupportedVersion(v) => write!(f, "unsupported certificate version {v}"),
            Self::WrongFamily { expected, got } => {
                write!(f, "wrong certificate family: expected {expected:?}, got {got:?}")
            }
            Self::WrongChecker { expected, got } => {
                write!(f, "wrong certificate checker: expected {expected:?}, got {got:?}")
            }
            Self::CheckFailed(msg) => write!(f, "certificate check failed: {msg}"),
        }
    }
}

impl std::error::Error for CertificateError {}

impl From<CertificateError> for MathError {
    fn from(err: CertificateError) -> Self {
        MathError::DomainError(err.to_string())
    }
}

/// A witness type that can be independently checked to produce an immutable certified value.
pub trait Certifiable: Sized {
    const FAMILY: &'static str;
    const VERSION: u32;
    const CHECKER: &'static str;
    type Value;

    fn verify(&self) -> Result<Self::Value, CertificateError>;
}

/// An immutable value backed by a checked witness. All fields are private and
/// deserialization has no bypass: it always validates the envelope and calls `W::verify()`.
#[derive(Clone, Debug)]
pub struct Certified<W: Certifiable> {
    version: u32,
    family: &'static str,
    checker: &'static str,
    witness: W,
    value: W::Value,
}

impl<W: Certifiable> Certified<W> {
    /// Validate `witness` through its independent checker before constructing `Certified<W>`.
    pub fn check(witness: W) -> Result<Self, CertificateError> {
        let value = witness.verify()?;
        Ok(Self {
            version: W::VERSION,
            family: W::FAMILY,
            checker: W::CHECKER,
            witness,
            value,
        })
    }

    pub fn version(&self) -> u32 {
        self.version
    }

    pub fn family(&self) -> &'static str {
        self.family
    }

    pub fn checker(&self) -> &'static str {
        self.checker
    }

    pub fn witness(&self) -> &W {
        &self.witness
    }

    pub fn value(&self) -> &W::Value {
        &self.value
    }

    pub fn into_value(self) -> W::Value {
        self.value
    }
}

#[derive(Serialize)]
struct CertEnvelopeRef<'a, W> {
    version: u32,
    family: &'static str,
    checker: &'static str,
    witness: &'a W,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CertEnvelopeRaw<W> {
    version: u32,
    #[serde(deserialize_with = "de_bounded_string::<128, _>")]
    family: String,
    #[serde(deserialize_with = "de_bounded_string::<128, _>")]
    checker: String,
    witness: W,
}

// --- Streaming bounded deserializers (reject oversized inputs before allocation) ---

pub const MAX_BOUNDED_RATIONAL_BYTES: usize = 8_192;
pub const MAX_BOUNDED_POLY_COEFFS: usize = 17;

struct BoundedStringVisitor<const MAX: usize>;

impl<'de, const MAX: usize> Visitor<'de> for BoundedStringVisitor<MAX> {
    type Value = String;

    fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "a string of at most {MAX} bytes")
    }

    fn visit_str<E: de::Error>(self, v: &str) -> Result<Self::Value, E> {
        if v.len() > MAX {
            return Err(E::custom(format!("string exceeds maximum length ({MAX} bytes)")));
        }
        Ok(v.to_owned())
    }

    fn visit_string<E: de::Error>(self, v: String) -> Result<Self::Value, E> {
        if v.len() > MAX {
            return Err(E::custom(format!("string exceeds maximum length ({MAX} bytes)")));
        }
        Ok(v)
    }
}

pub(crate) fn de_bounded_string<'de, const MAX: usize, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<String, D::Error> {
    deserializer.deserialize_string(BoundedStringVisitor::<MAX>)
}

struct BoundedOptStringSeed<const MAX: usize>;

impl<'de, const MAX: usize> DeserializeSeed<'de> for BoundedOptStringSeed<MAX> {
    type Value = Option<String>;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        struct OptVisitor<const M: usize>;
        impl<'de, const M: usize> Visitor<'de> for OptVisitor<M> {
            type Value = Option<String>;

            fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                write!(f, "an optional string of at most {M} bytes")
            }

            fn visit_none<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(None)
            }

            fn visit_unit<E: de::Error>(self) -> Result<Self::Value, E> {
                Ok(None)
            }

            fn visit_some<D2: Deserializer<'de>>(self, d: D2) -> Result<Self::Value, D2::Error> {
                de_bounded_string::<M, _>(d).map(Some)
            }
        }
        deserializer.deserialize_option(OptVisitor::<MAX>)
    }
}

pub(crate) fn de_bounded_opt_string<'de, const MAX: usize, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Option<String>, D::Error> {
    BoundedOptStringSeed::<MAX>.deserialize(deserializer)
}

#[derive(Clone, Copy)]
struct BoundedStringSeed<const MAX: usize>;

impl<'de, const MAX: usize> DeserializeSeed<'de> for BoundedStringSeed<MAX> {
    type Value = String;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        de_bounded_string::<MAX, _>(deserializer)
    }
}

#[derive(Clone, Copy)]
struct BoundedRationalSeed;

impl<'de> DeserializeSeed<'de> for BoundedRationalSeed {
    type Value = Rational;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        de_bounded_rational(deserializer)
    }
}

pub(crate) fn de_bounded_rational<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Rational, D::Error> {
    let s = de_bounded_string::<MAX_BOUNDED_RATIONAL_BYTES, _>(deserializer)?;
    Rational::parse(&s).map_err(de::Error::custom)
}

struct BoundedPolyRaw {
    var: char,
    coeffs: Vec<Rational>,
}

impl<'de> Deserialize<'de> for BoundedPolyRaw {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        #[serde(field_identifier, rename_all = "snake_case")]
        enum Field {
            Var,
            Coeffs,
        }

        struct PolyVisitor;

        impl<'de> Visitor<'de> for PolyVisitor {
            type Value = BoundedPolyRaw;

            fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                f.write_str("a bounded polynomial object with 'var' and 'coeffs'")
            }

            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
                let mut var: Option<char> = None;
                let mut coeffs: Option<Vec<Rational>> = None;
                while let Some(key) = map.next_key()? {
                    match key {
                        Field::Var => {
                            if var.is_some() {
                                return Err(de::Error::duplicate_field("var"));
                            }
                            let name = map.next_value_seed(BoundedStringSeed::<16>)?;
                            let ch = crate::symbols::one(&name).ok_or_else(|| {
                                de::Error::custom(format!("invalid polynomial variable {name:?}"))
                            })?;
                            var = Some(ch);
                        }
                        Field::Coeffs => {
                            if coeffs.is_some() {
                                return Err(de::Error::duplicate_field("coeffs"));
                            }
                            coeffs = Some(
                                map.next_value_seed(BoundedSeqSeed::<
                                    BoundedRationalSeed,
                                    MAX_BOUNDED_POLY_COEFFS,
                                >(BoundedRationalSeed))?,
                            );
                        }
                    }
                }
                let var = var.ok_or_else(|| de::Error::missing_field("var"))?;
                let coeffs = coeffs.ok_or_else(|| de::Error::missing_field("coeffs"))?;
                Ok(BoundedPolyRaw { var, coeffs })
            }
        }

        const FIELDS: &[&str] = &["var", "coeffs"];
        deserializer.deserialize_struct("Poly", FIELDS, PolyVisitor)
    }
}

#[derive(Clone, Copy)]
struct BoundedPolySeed;

impl<'de> DeserializeSeed<'de> for BoundedPolySeed {
    type Value = Poly;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        de_bounded_poly(deserializer)
    }
}

pub(crate) fn de_bounded_poly<'de, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Poly, D::Error> {
    let raw = BoundedPolyRaw::deserialize(deserializer)?;
    Ok(Poly {
        var: raw.var,
        coeffs: raw.coeffs,
    })
}

struct BoundedSeqSeed<S, const MAX: usize>(S);

impl<'de, S, const MAX: usize> DeserializeSeed<'de> for BoundedSeqSeed<S, MAX>
where
    S: DeserializeSeed<'de> + Copy,
{
    type Value = Vec<S::Value>;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        struct SeqVisitor<S2, const M: usize>(S2);
        impl<'de, S2, const M: usize> Visitor<'de> for SeqVisitor<S2, M>
        where
            S2: DeserializeSeed<'de> + Copy,
        {
            type Value = Vec<S2::Value>;

            fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                write!(f, "a sequence of at most {M} elements")
            }

            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Self::Value, A::Error> {
                if let Some(hint) = seq.size_hint() {
                    if hint > M {
                        return Err(de::Error::custom(format!(
                            "sequence length exceeds maximum ({M})"
                        )));
                    }
                }
                let mut out = Vec::new();
                while let Some(elem) = seq.next_element_seed(self.0)? {
                    if out.len() >= M {
                        return Err(de::Error::custom(format!(
                            "sequence length exceeds maximum ({M})"
                        )));
                    }
                    out.push(elem);
                }
                Ok(out)
            }
        }
        deserializer.deserialize_seq(SeqVisitor::<S, MAX>(self.0))
    }
}

struct StdDeserializeSeed<T>(PhantomData<T>);

impl<T> Clone for StdDeserializeSeed<T> {
    fn clone(&self) -> Self {
        *self
    }
}

impl<T> Copy for StdDeserializeSeed<T> {}

impl<'de, T: Deserialize<'de>> DeserializeSeed<'de> for StdDeserializeSeed<T> {
    type Value = T;

    fn deserialize<D: Deserializer<'de>>(self, deserializer: D) -> Result<Self::Value, D::Error> {
        T::deserialize(deserializer)
    }
}

pub(crate) fn de_bounded_vec<'de, T: Deserialize<'de>, const MAX: usize, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<T>, D::Error> {
    BoundedSeqSeed::<StdDeserializeSeed<T>, MAX>(StdDeserializeSeed(PhantomData))
        .deserialize(deserializer)
}

pub(crate) fn de_bounded_string_vec<
    'de,
    const MAX_ITEMS: usize,
    const MAX_LEN: usize,
    D: Deserializer<'de>,
>(
    deserializer: D,
) -> Result<Vec<String>, D::Error> {
    BoundedSeqSeed::<BoundedStringSeed<MAX_LEN>, MAX_ITEMS>(BoundedStringSeed).deserialize(deserializer)
}

pub(crate) fn de_bounded_poly_vec<'de, const MAX: usize, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<Vec<Poly>, D::Error> {
    BoundedSeqSeed::<BoundedPolySeed, MAX>(BoundedPolySeed).deserialize(deserializer)
}

pub(crate) fn de_bounded_line<'de, const MAX_LEN: usize, D: Deserializer<'de>>(
    deserializer: D,
) -> Result<[String; 3], D::Error> {
    let v = de_bounded_string_vec::<3, MAX_LEN, _>(deserializer)?;
    v.try_into()
        .map_err(|_| de::Error::custom("rendered line must contain exactly 3 string slots"))
}

pub(crate) fn de_bounded_string_map<
    'de,
    const MAX_ITEMS: usize,
    const MAX_KEY: usize,
    const MAX_VAL: usize,
    D: Deserializer<'de>,
>(
    deserializer: D,
) -> Result<BTreeMap<String, String>, D::Error> {
    struct MapVisitor<const MI: usize, const MK: usize, const MV: usize>;
    impl<'de, const MI: usize, const MK: usize, const MV: usize> Visitor<'de>
        for MapVisitor<MI, MK, MV>
    {
        type Value = BTreeMap<String, String>;

        fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            write!(f, "a map with at most {MI} entries")
        }

        fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Self::Value, A::Error> {
            if let Some(hint) = map.size_hint() {
                if hint > MI {
                    return Err(de::Error::custom(format!("map size exceeds maximum ({MI})")));
                }
            }
            let mut out = BTreeMap::new();
            while let Some((k, v)) =
                map.next_entry_seed(BoundedStringSeed::<MK>, BoundedStringSeed::<MV>)?
            {
                if out.len() >= MI {
                    return Err(de::Error::custom(format!("map size exceeds maximum ({MI})")));
                }
                out.insert(k, v);
            }
            Ok(out)
        }
    }
    deserializer.deserialize_map(MapVisitor::<MAX_ITEMS, MAX_KEY, MAX_VAL>)
}

impl<W: Certifiable + Serialize> Serialize for Certified<W> {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        CertEnvelopeRef {
            version: self.version,
            family: self.family,
            checker: self.checker,
            witness: &self.witness,
        }
        .serialize(serializer)
    }
}

impl<'de, W: Certifiable + Deserialize<'de>> Deserialize<'de> for Certified<W> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let raw = CertEnvelopeRaw::<W>::deserialize(deserializer)?;
        if raw.version != W::VERSION {
            return Err(de::Error::custom(CertificateError::UnsupportedVersion(raw.version)));
        }
        if raw.family != W::FAMILY {
            return Err(de::Error::custom(CertificateError::WrongFamily {
                expected: W::FAMILY,
                got: raw.family,
            }));
        }
        if raw.checker != W::CHECKER {
            return Err(de::Error::custom(CertificateError::WrongChecker {
                expected: W::CHECKER,
                got: raw.checker,
            }));
        }
        Self::check(raw.witness).map_err(de::Error::custom)
    }
}
