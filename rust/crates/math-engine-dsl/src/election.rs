use std::cmp::Ordering;

use math_engine_core::{MathError, Rational, Value};
use num_traits::ToPrimitive;

const MAX_BALLOTS: usize = 10_000;
const MAX_CANDIDATES: usize = 128;
const MAX_TOTAL_ENTRIES: usize = 100_000;
const MAX_ROW_LEN: usize = 16_384;
const MAX_RATIONAL_BITS: u64 = 128;
const MAX_WHOLE: i64 = 9_007_199_254_740_991;

const ELECTION_USAGE: &str = "Election takes its ballots, each as how many voters and then their order: Election([\"12 ABC\", \"8 BCA\", \"5 CAB\"]). The order is written \"ABC\", \"A > B > C\" or \"Ana, Ben, Cal\", and every ballot puts all the candidates in order.";

struct Ballot {
    count: i128,
    order: Vec<usize>,
    rank: Vec<usize>,
}

struct Election {
    names: Vec<String>,
    ballots: Vec<Ballot>,
}

pub fn election(rows: &[Value], method: &str, args: &[Value]) -> Result<Value, MathError> {
    let votes = Election::parse(rows)?;
    match method {
        "named" => {
            require_arity(method, args, 1)?;
            let idx = votes.named_index(&args[0])?;
            Ok(Value::Text(votes.name_at(idx)?.to_string()))
        }
        "total" => {
            require_arity(method, args, 0)?;
            Ok(Value::Rational(i128_to_rational(votes.total_votes()?)?))
        }
        "majority" => {
            require_arity(method, args, 0)?;
            Ok(Value::Rational(i128_to_rational(votes.majority()?)?))
        }
        "first" => {
            require_arity(method, args, 1)?;
            Ok(Value::Rational(i128_to_rational(votes.first(&args[0])?)?))
        }
        "prefer" => {
            require_arity(method, args, 2)?;
            Ok(Value::Rational(i128_to_rational(
                votes.prefer(&args[0], &args[1])?,
            )?))
        }
        "points" => {
            if args.is_empty() || args.len() > 2 {
                return Err(MathError::DomainError(format!(
                    "points expects 1 or 2 arguments, got {}.",
                    args.len()
                )));
            }
            let total = votes.points(&args[0], args.get(1))?;
            Ok(Value::Rational(i128_to_rational(total)?))
        }
        "plurality" => {
            require_arity(method, args, 0)?;
            Ok(Value::Text(votes.plurality()?))
        }
        "borda" => {
            require_arity(method, args, 0)?;
            Ok(Value::Text(votes.borda()?))
        }
        "runoff" => {
            require_arity(method, args, 0)?;
            Ok(Value::Text(votes.runoff()?))
        }
        "pairwise" => {
            require_arity(method, args, 0)?;
            Ok(Value::Text(votes.pairwise()?))
        }
        "condorcet" => {
            require_arity(method, args, 0)?;
            Ok(Value::Text(votes.condorcet()?))
        }
        _ => Err(MathError::DomainError(format!(
            "Unknown election method \"{}\".",
            method
        ))),
    }
}

impl Election {
    fn parse(rows: &[Value]) -> Result<Self, MathError> {
        if rows.is_empty() {
            return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
        }
        if rows.len() > MAX_BALLOTS {
            return Err(MathError::DomainError(format!(
                "Election: at most {} ballot rows are supported.",
                MAX_BALLOTS
            )));
        }

        let mut raw_ballots = Vec::with_capacity(rows.len());
        for row in rows {
            let parsed = match row {
                Value::Text(s) => parse_text_ballot(s)?,
                Value::List(items) => parse_list_ballot(items)?,
                _ => return Err(MathError::DomainError(ELECTION_USAGE.to_string())),
            };
            raw_ballots.push(parsed);
        }

        let cand_count = raw_ballots
            .first()
            .map(|(_, order)| order.len())
            .unwrap_or(0);
        if cand_count < 2 {
            return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
        }
        if cand_count > MAX_CANDIDATES {
            return Err(MathError::DomainError(format!(
                "Election: at most {} candidates are supported.",
                MAX_CANDIDATES
            )));
        }
        if rows.len().saturating_mul(cand_count) > MAX_TOTAL_ENTRIES {
            return Err(MathError::DomainError(
                "Election: total ballot size exceeds supported limit.".to_string(),
            ));
        }

        let mut names = raw_ballots[0].1.clone();
        names.sort_by(|a, b| cmp_utf16(a, b));
        if names.windows(2).any(|pair| pair[0] == pair[1]) {
            return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
        }

        let mut ballots = Vec::with_capacity(raw_ballots.len());
        let mut total_check = 0i128;
        for (count, raw_order) in raw_ballots {
            if raw_order.len() != cand_count {
                return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
            }
            let mut seen = vec![false; cand_count];
            let mut order = Vec::with_capacity(cand_count);
            let mut rank = vec![0usize; cand_count];
            for (pos, name) in raw_order.iter().enumerate() {
                let idx = names
                    .binary_search_by(|candidate| cmp_utf16(candidate, name))
                    .map_err(|_| MathError::DomainError(ELECTION_USAGE.to_string()))?;
                if seen[idx] {
                    return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
                }
                seen[idx] = true;
                order.push(idx);
                rank[idx] = pos;
            }
            let count_i128 = i128::from(count);
            total_check = total_check.checked_add(count_i128).ok_or_else(|| {
                MathError::DomainError("Election: vote total overflow.".to_string())
            })?;
            ballots.push(Ballot {
                count: count_i128,
                order,
                rank,
            });
        }

        Ok(Self { names, ballots })
    }

    fn name_at(&self, idx: usize) -> Result<&str, MathError> {
        self.names.get(idx).map(String::as_str).ok_or_else(|| {
            MathError::DomainError("Election: candidate index out of range.".to_string())
        })
    }

    fn named_index(&self, arg: &Value) -> Result<usize, MathError> {
        let query = value_to_name_query(arg)?;
        self.names
            .binary_search_by(|candidate| cmp_utf16(candidate, &query))
            .map_err(|_| {
                MathError::DomainError(format!(
                    "This election has no candidate named \"{}\". Its candidates are {}.",
                    query,
                    self.names.join(", ")
                ))
            })
    }

    fn total_votes(&self) -> Result<i128, MathError> {
        let mut sum = 0i128;
        for ballot in &self.ballots {
            sum = sum
                .checked_add(ballot.count)
                .ok_or_else(|| MathError::DomainError("total: vote total overflow.".to_string()))?;
        }
        Ok(sum)
    }

    fn majority(&self) -> Result<i128, MathError> {
        let total = self.total_votes()?;
        (total / 2)
            .checked_add(1)
            .ok_or_else(|| MathError::DomainError("majority: vote total overflow.".to_string()))
    }

    fn first(&self, name: &Value) -> Result<i128, MathError> {
        let who = self.named_index(name)?;
        let mut sum = 0i128;
        for ballot in &self.ballots {
            if ballot.order.first().copied() == Some(who) {
                sum = sum.checked_add(ballot.count).ok_or_else(|| {
                    MathError::DomainError("first: vote total overflow.".to_string())
                })?;
            }
        }
        Ok(sum)
    }

    fn prefer(&self, a: &Value, b: &Value) -> Result<i128, MathError> {
        let one = self.named_index(a)?;
        let two = self.named_index(b)?;
        let mut sum = 0i128;
        for ballot in &self.ballots {
            let r1 = ballot.rank.get(one).copied().ok_or_else(|| {
                MathError::DomainError("prefer: candidate index out of range.".to_string())
            })?;
            let r2 = ballot.rank.get(two).copied().ok_or_else(|| {
                MathError::DomainError("prefer: candidate index out of range.".to_string())
            })?;
            if r1 < r2 {
                sum = sum.checked_add(ballot.count).ok_or_else(|| {
                    MathError::DomainError("prefer: vote total overflow.".to_string())
                })?;
            }
        }
        Ok(sum)
    }

    fn points(&self, name: &Value, last: Option<&Value>) -> Result<i128, MathError> {
        let who = self.named_index(name)?;
        let low = match last {
            None => 1i64,
            Some(v) => whole_of_value(v, "points")?,
        };
        let size = self.names.len() as i128;
        let low = i128::from(low);
        let mut sum = 0i128;
        for ballot in &self.ballots {
            let pos = ballot.rank.get(who).copied().ok_or_else(|| {
                MathError::DomainError("points: candidate index out of range.".to_string())
            })? as i128;
            let weight = size
                .checked_sub(1)
                .and_then(|v| v.checked_sub(pos))
                .and_then(|v| v.checked_add(low))
                .ok_or_else(|| MathError::DomainError("points: score overflow.".to_string()))?;
            let term = ballot
                .count
                .checked_mul(weight)
                .ok_or_else(|| MathError::DomainError("points: score overflow.".to_string()))?;
            sum = sum
                .checked_add(term)
                .ok_or_else(|| MathError::DomainError("points: score overflow.".to_string()))?;
        }
        Ok(sum)
    }

    fn plurality(&self) -> Result<String, MathError> {
        let n = self.names.len();
        let mut scores = vec![0i128; n];
        for ballot in &self.ballots {
            if let Some(&first_cand) = ballot.order.first() {
                let slot = scores.get_mut(first_cand).ok_or_else(|| {
                    MathError::DomainError("plurality: candidate index out of range.".to_string())
                })?;
                *slot = slot.checked_add(ballot.count).ok_or_else(|| {
                    MathError::DomainError("plurality: vote total overflow.".to_string())
                })?;
            }
        }
        let all: Vec<usize> = (0..n).collect();
        self.leader_from_scores(&all, &scores, "plurality")
    }

    fn borda(&self) -> Result<String, MathError> {
        let n = self.names.len();
        let size = n as i128;
        let mut scores = vec![0i128; n];
        for ballot in &self.ballots {
            for (pos, &cand) in ballot.order.iter().enumerate() {
                let weight = size - (pos as i128);
                let term = ballot
                    .count
                    .checked_mul(weight)
                    .ok_or_else(|| MathError::DomainError("borda: score overflow.".to_string()))?;
                let slot = scores.get_mut(cand).ok_or_else(|| {
                    MathError::DomainError("borda: candidate index out of range.".to_string())
                })?;
                *slot = slot
                    .checked_add(term)
                    .ok_or_else(|| MathError::DomainError("borda: score overflow.".to_string()))?;
            }
        }
        let all: Vec<usize> = (0..n).collect();
        self.leader_from_scores(&all, &scores, "borda")
    }

    fn runoff(&self) -> Result<String, MathError> {
        let n = self.names.len();
        let mut active = vec![true; n];
        let mut remaining = n;
        let total = self.total_votes()?;
        let mut counts = vec![0i128; n];

        while remaining > 1 {
            tally_active_firsts(&self.ballots, &active, &mut counts)?;

            let mut most = i128::MIN;
            let mut least = i128::MAX;
            for i in 0..n {
                if active[i] {
                    if counts[i] > most {
                        most = counts[i];
                    }
                    if counts[i] < least {
                        least = counts[i];
                    }
                }
            }

            let twice_most = most.checked_mul(2).ok_or_else(|| {
                MathError::DomainError("runoff: vote total overflow.".to_string())
            })?;
            if twice_most > total {
                break;
            }

            let mut out_indices = Vec::new();
            for i in 0..n {
                if active[i] && counts[i] == least {
                    out_indices.push(i);
                }
            }

            if out_indices.len() == remaining || (out_indices.len() > 1 && least > 0) {
                let mut tied = Vec::with_capacity(out_indices.len());
                for &idx in &out_indices {
                    tied.push(self.name_at(idx)?);
                }
                return Err(MathError::DomainError(format!(
                    "runoff: {} tie for the fewest first places, so this method does not say who is out.",
                    tied.join(" and ")
                )));
            }

            for idx in out_indices {
                active[idx] = false;
                remaining -= 1;
            }
        }

        tally_active_firsts(&self.ballots, &active, &mut counts)?;
        let active_indices: Vec<usize> = (0..n).filter(|&i| active[i]).collect();
        self.leader_from_scores(&active_indices, &counts, "runoff")
    }

    fn pairwise_matrix(&self) -> Result<Vec<Vec<i128>>, MathError> {
        let n = self.names.len();
        let mut pref = vec![vec![0i128; n]; n];
        for ballot in &self.ballots {
            let ord = &ballot.order;
            for (p, &a) in ord.iter().enumerate() {
                let row = pref.get_mut(a).ok_or_else(|| {
                    MathError::DomainError("pairwise: candidate index out of range.".to_string())
                })?;
                for &b in ord.get((p + 1)..).unwrap_or(&[]) {
                    let cell = row.get_mut(b).ok_or_else(|| {
                        MathError::DomainError(
                            "pairwise: candidate index out of range.".to_string(),
                        )
                    })?;
                    *cell = cell.checked_add(ballot.count).ok_or_else(|| {
                        MathError::DomainError("pairwise: vote total overflow.".to_string())
                    })?;
                }
            }
        }
        Ok(pref)
    }

    fn pairwise(&self) -> Result<String, MathError> {
        let n = self.names.len();
        let pref = self.pairwise_matrix()?;
        let mut scores = vec![0i128; n];
        for i in 0..n {
            let mut pts = 0i128;
            for j in 0..n {
                if i == j {
                    continue;
                }
                match pref[i][j].cmp(&pref[j][i]) {
                    Ordering::Greater => pts += 2,
                    Ordering::Equal => pts += 1,
                    Ordering::Less => {}
                }
            }
            scores[i] = pts;
        }
        let all: Vec<usize> = (0..n).collect();
        self.leader_from_scores(&all, &scores, "pairwise")
    }

    fn condorcet(&self) -> Result<String, MathError> {
        let n = self.names.len();
        let pref = self.pairwise_matrix()?;
        for i in 0..n {
            if (0..n).all(|j| i == j || pref[i][j] > pref[j][i]) {
                return Ok(self.name_at(i)?.to_string());
            }
        }
        Err(MathError::DomainError(
            "condorcet: no candidate beats each of the others one against one.".to_string(),
        ))
    }

    fn leader_from_scores(
        &self,
        candidates: &[usize],
        scores: &[i128],
        doing: &str,
    ) -> Result<String, MathError> {
        let mut best_score = i128::MIN;
        let mut leaders = Vec::new();
        for &idx in candidates {
            let score = *scores.get(idx).ok_or_else(|| {
                MathError::DomainError(format!("{}: candidate index out of range.", doing))
            })?;
            match score.cmp(&best_score) {
                Ordering::Greater => {
                    best_score = score;
                    leaders.clear();
                    leaders.push(idx);
                }
                Ordering::Equal => {
                    leaders.push(idx);
                }
                Ordering::Less => {}
            }
        }
        match leaders.as_slice() {
            [] => Err(MathError::DomainError(format!(
                "{}: no candidates to compare.",
                doing
            ))),
            [winner] => Ok(self.name_at(*winner)?.to_string()),
            many => {
                let mut tied = Vec::with_capacity(many.len());
                for &idx in many {
                    tied.push(self.name_at(idx)?);
                }
                Err(MathError::DomainError(format!(
                    "{}: {} tie, so this method names no winner.",
                    doing,
                    tied.join(" and ")
                )))
            }
        }
    }
}

fn tally_active_firsts(
    ballots: &[Ballot],
    active: &[bool],
    counts: &mut [i128],
) -> Result<(), MathError> {
    for c in counts.iter_mut() {
        *c = 0;
    }
    for ballot in ballots {
        if let Some(&first_active) = ballot
            .order
            .iter()
            .find(|&&cand| active.get(cand).copied().unwrap_or(false))
        {
            let slot = counts.get_mut(first_active).ok_or_else(|| {
                MathError::DomainError("runoff: candidate index out of range.".to_string())
            })?;
            *slot = slot.checked_add(ballot.count).ok_or_else(|| {
                MathError::DomainError("runoff: vote total overflow.".to_string())
            })?;
        }
    }
    Ok(())
}

fn parse_text_ballot(s: &str) -> Result<(i64, Vec<String>), MathError> {
    if s.len() > MAX_ROW_LEN {
        return Err(MathError::DomainError(
            "Election: ballot entry exceeds maximum allowed length.".to_string(),
        ));
    }
    let trimmed_start = s.trim_start();
    let digit_end = trimmed_start
        .bytes()
        .take_while(|b| b.is_ascii_digit())
        .count();
    if digit_end == 0 {
        return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
    }
    let count_str = &trimmed_start[..digit_end];
    let after_digits = &trimmed_start[digit_end..];

    let ws1_trimmed = after_digits.trim_start();
    let ws1_len = after_digits.len() - ws1_trimmed.len();

    let order_candidate = if let Some(after_colon) = ws1_trimmed.strip_prefix(':') {
        let ws2_trimmed = after_colon.trim_start();
        let ws2_len = after_colon.len() - ws2_trimmed.len();
        if ws2_len > 0 && !ws2_trimmed.is_empty() {
            ws2_trimmed
        } else if ws1_len > 0 {
            ws1_trimmed
        } else {
            return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
        }
    } else if ws1_len > 0 {
        ws1_trimmed
    } else {
        return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
    };

    let order_str = order_candidate.trim_end();
    if order_str.is_empty()
        || order_str
            .chars()
            .any(|c| matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}'))
    {
        return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
    }

    let count = whole_of_str(count_str, "Election")?;
    if count < 1 {
        return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
    }
    let order = split_order(order_str);
    if order.len() > MAX_CANDIDATES {
        return Err(MathError::DomainError(format!(
            "Election: at most {} candidates are supported.",
            MAX_CANDIDATES
        )));
    }
    Ok((count, order))
}

fn parse_list_ballot(items: &[Value]) -> Result<(i64, Vec<String>), MathError> {
    if items.len() <= 2 {
        return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
    }
    if items.len() - 1 > MAX_CANDIDATES {
        return Err(MathError::DomainError(format!(
            "Election: at most {} candidates are supported.",
            MAX_CANDIDATES
        )));
    }
    let count = whole_of_value(&items[0], "Election")?;
    if count < 1 {
        return Err(MathError::DomainError(ELECTION_USAGE.to_string()));
    }
    let mut joined = String::new();
    for (idx, item) in items[1..].iter().enumerate() {
        if idx > 0 {
            joined.push_str(" > ");
        }
        let part = value_to_candidate_fragment(item)?;
        if joined.len().saturating_add(part.len()) > MAX_ROW_LEN {
            return Err(MathError::DomainError(
                "Election: ballot entry exceeds maximum allowed length.".to_string(),
            ));
        }
        joined.push_str(&part);
    }
    let order = split_order(&joined);
    if order.len() > MAX_CANDIDATES {
        return Err(MathError::DomainError(format!(
            "Election: at most {} candidates are supported.",
            MAX_CANDIDATES
        )));
    }
    Ok((count, order))
}

fn split_order(s: &str) -> Vec<String> {
    if s.contains('>') || s.contains(',') {
        s.split(|c| c == '>' || c == ',')
            .map(str::trim)
            .filter(|part| !part.is_empty())
            .map(str::to_string)
            .collect()
    } else if s.chars().any(char::is_whitespace) {
        s.split_whitespace().map(str::to_string).collect()
    } else {
        s.chars().map(|c| c.to_string()).collect()
    }
}

fn value_to_candidate_fragment(v: &Value) -> Result<String, MathError> {
    match v {
        Value::Text(s) => {
            if s.len() > MAX_ROW_LEN {
                return Err(MathError::DomainError(
                    "Election: candidate name exceeds maximum allowed length.".to_string(),
                ));
            }
            Ok(s.clone())
        }
        Value::Rational(r) => {
            if r.bits() > MAX_RATIONAL_BITS {
                return Err(MathError::DomainError(
                    "Election: numeric candidate label is too large.".to_string(),
                ));
            }
            Ok(r.to_string())
        }
        _ => Err(MathError::DomainError(ELECTION_USAGE.to_string())),
    }
}

fn value_to_name_query(v: &Value) -> Result<String, MathError> {
    match v {
        Value::Text(s) => {
            if s.len() > MAX_ROW_LEN {
                return Err(MathError::DomainError(
                    "Election: candidate name exceeds maximum allowed length.".to_string(),
                ));
            }
            Ok(s.trim().to_string())
        }
        Value::Rational(r) => {
            if r.bits() > MAX_RATIONAL_BITS {
                return Err(MathError::DomainError(
                    "Election: candidate name is too large.".to_string(),
                ));
            }
            Ok(r.to_string())
        }
        _ => Err(MathError::DomainError(
            "Election: candidate name must be text or a number.".to_string(),
        )),
    }
}

fn whole_of_str(s: &str, context: &str) -> Result<i64, MathError> {
    let trimmed = s.trim();
    if trimmed.is_empty() || !trimmed.bytes().all(|b| b.is_ascii_digit()) {
        return Err(MathError::DomainError(format!(
            "{}: expected a non-negative whole number, got \"{}\".",
            context, s
        )));
    }
    let stripped = trimmed.trim_start_matches('0');
    if stripped.is_empty() {
        return Ok(0);
    }
    if stripped.len() > 16 {
        return Err(MathError::DomainError(format!(
            "{}: whole number exceeds maximum supported value.",
            context
        )));
    }
    let val = stripped.parse::<i64>().map_err(|_| {
        MathError::DomainError(format!(
            "{}: whole number exceeds maximum supported value.",
            context
        ))
    })?;
    if val > MAX_WHOLE {
        return Err(MathError::DomainError(format!(
            "{}: whole number exceeds maximum supported value.",
            context
        )));
    }
    Ok(val)
}

fn whole_of_value(v: &Value, context: &str) -> Result<i64, MathError> {
    match v {
        Value::Rational(r) => {
            if !r.is_integer() || r.is_negative() {
                return Err(MathError::DomainError(format!(
                    "{}: expected a non-negative whole number.",
                    context
                )));
            }
            if r.bits() > 64 {
                return Err(MathError::DomainError(format!(
                    "{}: whole number exceeds maximum supported value.",
                    context
                )));
            }
            let val = r.numer().to_i64().ok_or_else(|| {
                MathError::DomainError(format!(
                    "{}: whole number exceeds maximum supported value.",
                    context
                ))
            })?;
            if val < 0 || val > MAX_WHOLE {
                return Err(MathError::DomainError(format!(
                    "{}: whole number exceeds maximum supported value.",
                    context
                )));
            }
            Ok(val)
        }
        Value::Text(s) => {
            if s.len() > MAX_ROW_LEN {
                return Err(MathError::DomainError(format!(
                    "{}: input exceeds maximum allowed length.",
                    context
                )));
            }
            whole_of_str(s, context)
        }
        _ => Err(MathError::DomainError(format!(
            "{}: expected a non-negative whole number.",
            context
        ))),
    }
}

fn require_arity(method: &str, args: &[Value], expected: usize) -> Result<(), MathError> {
    if args.len() != expected {
        return Err(MathError::DomainError(format!(
            "{} expects {} argument{}, got {}.",
            method,
            expected,
            if expected == 1 { "" } else { "s" },
            args.len()
        )));
    }
    Ok(())
}

fn cmp_utf16(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

fn i128_to_rational(n: i128) -> Result<Rational, MathError> {
    if let Ok(v) = i64::try_from(n) {
        Ok(Rational::from_i64(v))
    } else {
        Rational::parse(&n.to_string())
    }
}
