use math_engine_core::{MathError, Rational, Value};
use std::cmp::Ordering;
use std::collections::{BTreeMap, BinaryHeap, HashMap, VecDeque};

const MAX_ROADS: usize = 4096;
const MAX_VERTICES: usize = 4096;
const MAX_JOBS: usize = 4096;
const MAX_JOB_PARTS: usize = 1024;
const MAX_TOTAL_DEPS: usize = 32_768;
const MAX_NAME_LEN: usize = 1024;
const MAX_NUM_STR_LEN: usize = 256;
const MAX_EXP_ABS: u32 = 300;
const MAX_BITS: u64 = 4096;
const MAX_COLOR_VERTICES: usize = 16;
const MAX_COLOR_STEPS: u32 = 2_000_000;

const NETWORK_USAGE: &str = "Network takes its roads, each as its two ends and then its length: Network([\"AB 4\", \"BC 2\", \"AC 5\"]). The ends are written \"AB\", \"A-B\" or as two words.";
const SCHEDULE_USAGE: &str = "Schedule takes its jobs, each as its name, its time and the jobs done before it: Schedule([\"A 3\", \"B 2 A\", \"C 4 A B\"]).";

enum Part {
    Text(String),
    Num(Rational),
}

struct Road {
    a: usize,
    b: usize,
    size: Rational,
    name: String,
}

struct Web {
    names: Vec<String>,
    name_to_id: HashMap<String, usize>,
    roads: Vec<Road>,
}

struct Job {
    name: String,
    time: Rational,
    after: Vec<usize>,
}

struct Plan {
    jobs: Vec<Job>,
    name_to_id: HashMap<String, usize>,
    order: Vec<usize>,
    start: Vec<Rational>,
    finish: Vec<Rational>,
    late: Vec<Rational>,
    whole: Rational,
}

struct Dsu {
    parent: Vec<usize>,
    rank: Vec<u8>,
}

impl Dsu {
    fn new(n: usize) -> Self {
        Self {
            parent: (0..n).collect(),
            rank: vec![0; n],
        }
    }

    fn find(&mut self, mut x: usize) -> usize {
        let mut root = x;
        while self.parent[root] != root {
            root = self.parent[root];
        }
        while self.parent[x] != root {
            let next = self.parent[x];
            self.parent[x] = root;
            x = next;
        }
        root
    }

    fn union(&mut self, a: usize, b: usize) -> bool {
        let ra = self.find(a);
        let rb = self.find(b);
        if ra == rb {
            return false;
        }
        match self.rank[ra].cmp(&self.rank[rb]) {
            Ordering::Less => self.parent[ra] = rb,
            Ordering::Greater => self.parent[rb] = ra,
            Ordering::Equal => {
                self.parent[rb] = ra;
                self.rank[ra] = self.rank[ra].saturating_add(1);
            }
        }
        true
    }
}

#[derive(Eq, PartialEq)]
struct HeapItem {
    dist: Rational,
    node: usize,
}

impl Ord for HeapItem {
    fn cmp(&self, other: &Self) -> Ordering {
        other
            .dist
            .cmp(&self.dist)
            .then_with(|| other.node.cmp(&self.node))
    }
}

impl PartialOrd for HeapItem {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

fn checked_add(a: Rational, b: Rational) -> Result<Rational, MathError> {
    let sum = a + b;
    if sum.bits() > MAX_BITS {
        return Err(MathError::DomainError(
            "number size limit exceeded during calculation.".to_string(),
        ));
    }
    Ok(sum)
}

fn checked_sub(a: Rational, b: Rational) -> Result<Rational, MathError> {
    let diff = a - b;
    if diff.bits() > MAX_BITS {
        return Err(MathError::DomainError(
            "number size limit exceeded during calculation.".to_string(),
        ));
    }
    Ok(diff)
}

fn cmp_utf16(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

fn looks_number_str(s: &str) -> bool {
    let mut chars = s.chars();
    let first = match chars.next() {
        Some(c) => c,
        None => return false,
    };
    let next = if first == '-' || first == '\u{2212}' {
        match chars.next() {
            Some(c) => c,
            None => return false,
        }
    } else {
        first
    };
    if next == '.' {
        matches!(chars.next(), Some(c) if c.is_ascii_digit())
    } else {
        next.is_ascii_digit()
    }
}

fn looks_number(part: &Part) -> bool {
    match part {
        Part::Num(_) => true,
        Part::Text(s) => looks_number_str(s),
    }
}

fn parse_rational_str(raw: &str, who: &str) -> Result<Rational, MathError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_NUM_STR_LEN {
        return Err(MathError::DomainError(format!(
            "{who}: invalid number \"{raw}\"."
        )));
    }

    let mut normalized = String::with_capacity(trimmed.len() + 2);
    let rest = if let Some(after) = trimmed.strip_prefix('\u{2212}') {
        normalized.push('-');
        after
    } else {
        trimmed
    };

    if rest.starts_with('.') {
        normalized.push('0');
        normalized.push_str(rest);
    } else if let Some(after) = rest.strip_prefix("-.") {
        normalized.push_str("-0.");
        normalized.push_str(after);
    } else {
        normalized.push_str(rest);
    }

    if let Some(pos) = normalized.find(|c| c == 'e' || c == 'E') {
        let exp_str = &normalized[pos + 1..];
        let exp: i32 = exp_str
            .parse()
            .map_err(|_| MathError::DomainError(format!("{who}: invalid number \"{raw}\".")))?;
        if exp.unsigned_abs() > MAX_EXP_ABS {
            return Err(MathError::DomainError(format!(
                "{who}: number exponent out of range \"{raw}\"."
            )));
        }
    }

    let val = Rational::parse(&normalized)
        .map_err(|_| MathError::DomainError(format!("{who}: invalid number \"{raw}\".")))?;
    if val.bits() > MAX_BITS {
        return Err(MathError::DomainError(format!(
            "{who}: number exceeds size limit."
        )));
    }
    Ok(val)
}

fn take_rational(part: Part, who: &str) -> Result<Rational, MathError> {
    match part {
        Part::Num(r) => {
            if r.bits() > MAX_BITS {
                return Err(MathError::DomainError(format!(
                    "{who}: number exceeds size limit."
                )));
            }
            Ok(r)
        }
        Part::Text(s) => parse_rational_str(&s, who),
    }
}

fn part_to_trimmed_string(part: &Part, usage: &str) -> Result<String, MathError> {
    let s = match part {
        Part::Text(t) => t.trim().to_string(),
        Part::Num(r) => r.to_string(),
    };
    if s.len() > MAX_NAME_LEN {
        return Err(MathError::DomainError(format!(
            "{usage} Name exceeds maximum length."
        )));
    }
    Ok(s)
}

fn value_to_name_arg(val: &Value, context: &str) -> Result<String, MathError> {
    let s = match val {
        Value::Text(t) => t.trim().to_string(),
        Value::Rational(r) => {
            if r.bits() > MAX_BITS {
                return Err(MathError::DomainError(format!(
                    "{context}: name exceeds size limit."
                )));
            }
            r.to_string()
        }
        _ => {
            return Err(MathError::DomainError(format!(
                "{context}: expected a name as text."
            )));
        }
    };
    if s.len() > MAX_NAME_LEN {
        return Err(MathError::DomainError(format!(
            "{context}: name exceeds maximum length."
        )));
    }
    Ok(s)
}

fn parse_row_parts(
    row: &Value,
    max_parts: usize,
    usage: &str,
    who: &str,
) -> Result<Vec<Part>, MathError> {
    match row {
        Value::Text(line) => {
            let mut parts = Vec::new();
            for piece in line
                .split(|c: char| c.is_whitespace() || c == ',' || c == ';' || c == '\u{FEFF}')
                .filter(|p| !p.is_empty())
            {
                if parts.len() >= max_parts {
                    return Err(MathError::DomainError(format!(
                        "{who}: row has too many entries."
                    )));
                }
                parts.push(Part::Text(piece.to_string()));
            }
            if parts.is_empty() {
                return Err(MathError::DomainError(usage.to_string()));
            }
            Ok(parts)
        }
        Value::List(items) => {
            if items.is_empty() {
                return Err(MathError::DomainError(usage.to_string()));
            }
            if items.len() > max_parts {
                return Err(MathError::DomainError(format!(
                    "{who}: row has too many entries."
                )));
            }
            let mut parts = Vec::with_capacity(items.len());
            for item in items {
                match item {
                    Value::Text(s) => parts.push(Part::Text(s.clone())),
                    Value::Rational(r) => {
                        if r.bits() > MAX_BITS {
                            return Err(MathError::DomainError(format!(
                                "{who}: number exceeds size limit."
                            )));
                        }
                        parts.push(Part::Num(r.clone()));
                    }
                    _ => return Err(MathError::DomainError(usage.to_string())),
                }
            }
            Ok(parts)
        }
        _ => Err(MathError::DomainError(usage.to_string())),
    }
}

fn is_dash(c: char) -> bool {
    c == '-' || c == '\u{2013}' || c == '\u{2014}'
}

fn is_two_ascii_letters(s: &str) -> bool {
    let bytes = s.as_bytes();
    bytes.len() == 2 && bytes[0].is_ascii_alphabetic() && bytes[1].is_ascii_alphabetic()
}

fn pick_heavier(a: Option<usize>, b: Option<usize>, roads: &[Road]) -> Option<usize> {
    match (a, b) {
        (Some(ia), Some(ib)) => {
            if roads[ia].size >= roads[ib].size {
                Some(ia)
            } else {
                Some(ib)
            }
        }
        (Some(ia), None) => Some(ia),
        (None, Some(ib)) => Some(ib),
        (None, None) => None,
    }
}

fn is_bipartite(n: usize, adj: &[u16; MAX_COLOR_VERTICES]) -> bool {
    let mut color = [0u8; MAX_COLOR_VERTICES];
    let mut queue = VecDeque::with_capacity(n);
    for start in 0..n {
        if color[start] != 0 {
            continue;
        }
        color[start] = 1;
        queue.push_back(start);
        while let Some(u) = queue.pop_front() {
            let next_col = 3 - color[u];
            let mut nb = adj[u];
            while nb != 0 {
                let v = nb.trailing_zeros() as usize;
                nb &= nb - 1;
                if color[v] == 0 {
                    color[v] = next_col;
                    queue.push_back(v);
                } else if color[v] == color[u] {
                    return false;
                }
            }
        }
    }
    true
}

fn greedy_dsatur_upper(n: usize, adj: &[u16; MAX_COLOR_VERTICES]) -> u8 {
    let mut colors = [0u8; MAX_COLOR_VERTICES];
    let mut max_used = 0u8;

    for _ in 0..n {
        let mut best_v = 0usize;
        let mut found = false;
        let mut best_sat = 0u32;
        let mut best_deg = 0u32;
        let mut best_forb = 0u32;

        for u in 0..n {
            if colors[u] != 0 {
                continue;
            }
            let mut forb = 0u32;
            let mut uncolored_deg = 0u32;
            let mut nb = adj[u];
            while nb != 0 {
                let w = nb.trailing_zeros() as usize;
                nb &= nb - 1;
                let cw = colors[w];
                if cw != 0 {
                    forb |= 1u32 << cw;
                } else {
                    uncolored_deg += 1;
                }
            }
            let sat = forb.count_ones();
            let better = !found
                || sat > best_sat
                || (sat == best_sat
                    && (uncolored_deg > best_deg || (uncolored_deg == best_deg && u < best_v)));
            if better {
                found = true;
                best_v = u;
                best_sat = sat;
                best_deg = uncolored_deg;
                best_forb = forb;
            }
        }

        let mut c = 1u8;
        while (best_forb & (1u32 << c)) != 0 {
            c += 1;
        }
        colors[best_v] = c;
        if c > max_used {
            max_used = c;
        }
    }

    max_used
}

fn can_color(n: usize, adj: &[u16; MAX_COLOR_VERTICES], most: u8) -> Result<bool, MathError> {
    #[derive(Clone, Copy)]
    struct Frame {
        vertex: usize,
        next_color: u8,
        max_color: u8,
        forbidden: u32,
        used_before: u8,
    }

    let mut colors = [0u8; MAX_COLOR_VERTICES];
    let mut stack = [Frame {
        vertex: 0,
        next_color: 1,
        max_color: 1,
        forbidden: 0,
        used_before: 0,
    }; MAX_COLOR_VERTICES];

    let mut first = 0usize;
    let mut first_deg = 0u32;
    for u in 0..n {
        let d = adj[u].count_ones();
        if u == 0 || d > first_deg {
            first = u;
            first_deg = d;
        }
    }

    stack[0] = Frame {
        vertex: first,
        next_color: 1,
        max_color: 1,
        forbidden: 0,
        used_before: 0,
    };
    let mut sp: usize = 1;
    let mut steps: u32 = 0;

    while sp > 0 {
        steps += 1;
        if steps > MAX_COLOR_STEPS {
            return Err(MathError::DomainError(
                "colors: search limit exceeded.".to_string(),
            ));
        }

        let top = sp - 1;
        let v = stack[top].vertex;

        let mut chosen = 0u8;
        while stack[top].next_color <= stack[top].max_color {
            let c = stack[top].next_color;
            stack[top].next_color += 1;
            if (stack[top].forbidden & (1u32 << c)) == 0 {
                chosen = c;
                break;
            }
        }

        if chosen == 0 {
            colors[v] = 0;
            sp -= 1;
            continue;
        }

        colors[v] = chosen;
        if sp == n {
            return Ok(true);
        }

        let used_after = stack[top].used_before.max(chosen);
        let next_max = (used_after + 1).min(most);
        let avail_mask = ((1u32 << (next_max as u32 + 1)) - 1) & !1u32;

        let mut best_v: Option<usize> = None;
        let mut best_sat = 0u32;
        let mut best_deg = 0u32;
        let mut best_forb = 0u32;
        let mut dead = false;

        for u in 0..n {
            if colors[u] != 0 {
                continue;
            }
            let mut forb = 0u32;
            let mut uncolored_deg = 0u32;
            let mut nb = adj[u];
            while nb != 0 {
                let w = nb.trailing_zeros() as usize;
                nb &= nb - 1;
                let cw = colors[w];
                if cw != 0 {
                    forb |= 1u32 << cw;
                } else {
                    uncolored_deg += 1;
                }
            }
            if (forb & avail_mask) == avail_mask {
                dead = true;
                break;
            }
            let sat = forb.count_ones();
            let better = match best_v {
                None => true,
                Some(bv) => {
                    sat > best_sat
                        || (sat == best_sat
                            && (uncolored_deg > best_deg || (uncolored_deg == best_deg && u < bv)))
                }
            };
            if better {
                best_v = Some(u);
                best_sat = sat;
                best_deg = uncolored_deg;
                best_forb = forb;
            }
        }

        if dead {
            continue;
        }

        if let Some(next_v) = best_v {
            stack[sp] = Frame {
                vertex: next_v,
                next_color: 1,
                max_color: next_max,
                forbidden: best_forb,
                used_before: used_after,
            };
            sp += 1;
        }
    }

    Ok(false)
}

impl Web {
    fn from_rows(rows: &[Value]) -> Result<Self, MathError> {
        if rows.is_empty() {
            return Err(MathError::DomainError(NETWORK_USAGE.to_string()));
        }
        if rows.len() > MAX_ROADS {
            return Err(MathError::DomainError(format!(
                "Network accepts at most {MAX_ROADS} roads."
            )));
        }

        let mut names: Vec<String> = Vec::new();
        let mut name_to_id: HashMap<String, usize> = HashMap::new();
        let mut roads: Vec<Road> = Vec::with_capacity(rows.len());

        for row in rows {
            let mut parts = parse_row_parts(row, 4, NETWORK_USAGE, "Network")?;
            let size = if parts.len() > 1 && looks_number(&parts[parts.len() - 1]) {
                let last = parts
                    .pop()
                    .ok_or_else(|| MathError::DomainError(NETWORK_USAGE.to_string()))?;
                take_rational(last, "Network")?
            } else {
                Rational::one()
            };

            let mut trimmed_parts = Vec::with_capacity(parts.len());
            for part in &parts {
                trimmed_parts.push(part_to_trimmed_string(part, NETWORK_USAGE)?);
            }

            let road_name = trimmed_parts.join(" ");

            let ends: Vec<String> =
                if trimmed_parts.len() == 1 && trimmed_parts[0].chars().any(is_dash) {
                    trimmed_parts[0]
                        .split(is_dash)
                        .map(|s| s.trim().to_string())
                        .collect()
                } else if trimmed_parts.len() == 1 && is_two_ascii_letters(&trimmed_parts[0]) {
                    trimmed_parts[0].chars().map(|c| c.to_string()).collect()
                } else {
                    trimmed_parts
                };

            if ends.len() != 2 || ends[0].is_empty() || ends[1].is_empty() || ends[0] == ends[1] {
                return Err(MathError::DomainError(NETWORK_USAGE.to_string()));
            }

            let mut ids = [0usize; 2];
            for (slot, end_name) in ends.into_iter().enumerate() {
                if let Some(&existing) = name_to_id.get(&end_name) {
                    ids[slot] = existing;
                } else {
                    if names.len() >= MAX_VERTICES {
                        return Err(MathError::DomainError(format!(
                            "Network accepts at most {MAX_VERTICES} places."
                        )));
                    }
                    let id = names.len();
                    name_to_id.insert(end_name.clone(), id);
                    names.push(end_name);
                    ids[slot] = id;
                }
            }

            roads.push(Road {
                a: ids[0],
                b: ids[1],
                size,
                name: road_name,
            });
        }

        Ok(Self {
            names,
            name_to_id,
            roads,
        })
    }

    fn sorted_vertex_ids(&self) -> Vec<usize> {
        let mut ids: Vec<usize> = (0..self.names.len()).collect();
        ids.sort_by(|&a, &b| cmp_utf16(&self.names[a], &self.names[b]));
        ids
    }

    fn placed_id(&self, arg: &Value) -> Result<usize, MathError> {
        let name = value_to_name_arg(arg, "Network")?;
        if let Some(&id) = self.name_to_id.get(&name) {
            Ok(id)
        } else {
            let places: Vec<&str> = self
                .sorted_vertex_ids()
                .into_iter()
                .map(|id| self.names[id].as_str())
                .collect();
            Err(MathError::DomainError(format!(
                "This network has no place named \"{name}\". Its places are {}.",
                places.join(", ")
            )))
        }
    }

    fn vertices(&self) -> Value {
        Value::List(
            self.sorted_vertex_ids()
                .into_iter()
                .map(|id| Value::Text(self.names[id].clone()))
                .collect(),
        )
    }

    fn degree(&self, arg: &Value) -> Result<Value, MathError> {
        let id = self.placed_id(arg)?;
        let count = self
            .roads
            .iter()
            .filter(|road| road.a == id || road.b == id)
            .count();
        Ok(Value::Rational(Rational::from_i64(count as i64)))
    }

    fn odd(&self) -> Value {
        let mut deg = vec![0usize; self.names.len()];
        for road in &self.roads {
            deg[road.a] += 1;
            deg[road.b] += 1;
        }
        Value::List(
            self.sorted_vertex_ids()
                .into_iter()
                .filter(|&id| deg[id] % 2 == 1)
                .map(|id| Value::Text(self.names[id].clone()))
                .collect(),
        )
    }

    fn total(&self) -> Result<Value, MathError> {
        let mut sum = Rational::zero();
        for road in &self.roads {
            sum = checked_add(sum, road.size.clone())?;
        }
        Ok(Value::Rational(sum))
    }

    fn connected(&self) -> Value {
        let n = self.names.len();
        let mut adj = vec![Vec::new(); n];
        for road in &self.roads {
            adj[road.a].push(road.b);
            adj[road.b].push(road.a);
        }

        let mut seen = vec![false; n];
        let mut stack = Vec::with_capacity(n);
        seen[0] = true;
        stack.push(0usize);
        let mut count = 1usize;

        while let Some(u) = stack.pop() {
            for &v in &adj[u] {
                if !seen[v] {
                    seen[v] = true;
                    count += 1;
                    stack.push(v);
                }
            }
        }

        Value::Bool(count == n)
    }

    fn tree(&self) -> Result<Value, MathError> {
        let n = self.names.len();
        let mut order: Vec<usize> = (0..self.roads.len()).collect();
        order.sort_by(|&i, &j| {
            self.roads[i]
                .size
                .cmp(&self.roads[j].size)
                .then_with(|| i.cmp(&j))
        });

        let mut dsu = Dsu::new(n);
        let mut kept: Vec<usize> = Vec::with_capacity(n.saturating_sub(1));
        let mut rest: Vec<usize> = Vec::new();

        for idx in order {
            let road = &self.roads[idx];
            if dsu.union(road.a, road.b) {
                kept.push(idx);
            } else {
                rest.push(idx);
            }
        }

        if kept.len() != n - 1 {
            return Err(MathError::DomainError(
                "tree: this network is not all joined up, so no one tree reaches every place."
                    .to_string(),
            ));
        }

        let mut unique = true;
        if !rest.is_empty() {
            let mut mst_adj: Vec<Vec<(usize, usize)>> = vec![Vec::new(); n];
            for &idx in &kept {
                let road = &self.roads[idx];
                mst_adj[road.a].push((road.b, idx));
                mst_adj[road.b].push((road.a, idx));
            }

            let log = (usize::BITS - n.leading_zeros()).max(1) as usize;
            let mut depth = vec![0usize; n];
            let mut up = vec![vec![0usize; n]; log];
            let mut max_edge: Vec<Vec<Option<usize>>> = vec![vec![None; n]; log];
            let mut visited = vec![false; n];
            let mut queue = VecDeque::with_capacity(n);

            visited[0] = true;
            up[0][0] = 0;
            max_edge[0][0] = None;
            queue.push_back(0usize);

            while let Some(u) = queue.pop_front() {
                for &(v, road_idx) in &mst_adj[u] {
                    if !visited[v] {
                        visited[v] = true;
                        depth[v] = depth[u] + 1;
                        up[0][v] = u;
                        max_edge[0][v] = Some(road_idx);
                        queue.push_back(v);
                    }
                }
            }

            for k in 1..log {
                for v in 0..n {
                    let mid = up[k - 1][v];
                    up[k][v] = up[k - 1][mid];
                    max_edge[k][v] =
                        pick_heavier(max_edge[k - 1][v], max_edge[k - 1][mid], &self.roads);
                }
            }

            for &idx in &rest {
                let road = &self.roads[idx];
                let mut u = road.a;
                let mut v = road.b;
                if depth[u] < depth[v] {
                    std::mem::swap(&mut u, &mut v);
                }

                let mut best: Option<usize> = None;
                let mut diff = depth[u] - depth[v];
                let mut bit = 0usize;
                while diff > 0 {
                    if (diff & 1) != 0 {
                        best = pick_heavier(best, max_edge[bit][u], &self.roads);
                        u = up[bit][u];
                    }
                    diff >>= 1;
                    bit += 1;
                }

                if u != v {
                    for k in (0..log).rev() {
                        if up[k][u] != up[k][v] {
                            best = pick_heavier(best, max_edge[k][u], &self.roads);
                            best = pick_heavier(best, max_edge[k][v], &self.roads);
                            u = up[k][u];
                            v = up[k][v];
                        }
                    }
                    best = pick_heavier(best, max_edge[0][u], &self.roads);
                    best = pick_heavier(best, max_edge[0][v], &self.roads);
                }

                let heaviest = best.ok_or_else(|| {
                    MathError::DomainError(
                        "tree: internal path error while checking uniqueness.".to_string(),
                    )
                })?;
                if self.roads[heaviest].size >= road.size {
                    unique = false;
                    break;
                }
            }
        }

        let mut weight = Rational::zero();
        let mut road_names = Vec::with_capacity(kept.len());
        for idx in kept {
            weight = checked_add(weight, self.roads[idx].size.clone())?;
            road_names.push(Value::Text(self.roads[idx].name.clone()));
        }

        let mut out = BTreeMap::new();
        out.insert("weight".to_string(), Value::Rational(weight));
        // Every optimum has the same weight, even if its edges are ambiguous.
        out.insert(
            "roads".to_string(),
            if unique {
                Value::List(road_names)
            } else {
                crate::models::withheld(
                    "More than one tree is the shortest here, so a problem cannot ask which roads it has. Ask for its \
                     length: tree().weight."
                        .into(),
                )
            },
        );
        Ok(Value::Record(out))
    }

    fn shortest(&self, from_arg: &Value, to_arg: &Value) -> Result<Value, MathError> {
        let start = self.placed_id(from_arg)?;
        let end = self.placed_id(to_arg)?;

        let zero = Rational::zero();
        if self.roads.iter().any(|road| road.size <= zero) {
            return Err(MathError::DomainError(
                "shortest takes roads longer than 0.".to_string(),
            ));
        }

        if start == end {
            let mut out = BTreeMap::new();
            out.insert("length".to_string(), Value::Rational(zero));
            out.insert(
                "path".to_string(),
                Value::List(vec![Value::Text(self.names[start].clone())]),
            );
            return Ok(Value::Record(out));
        }

        let n = self.names.len();
        let mut adj: Vec<Vec<(usize, usize)>> = vec![Vec::new(); n];
        for (idx, road) in self.roads.iter().enumerate() {
            adj[road.a].push((road.b, idx));
            adj[road.b].push((road.a, idx));
        }

        let mut far: Vec<Option<Rational>> = vec![None; n];
        let mut ways: Vec<u8> = vec![0; n];
        let mut back: Vec<Option<usize>> = vec![None; n];
        let mut done: Vec<bool> = vec![false; n];
        let mut heap: BinaryHeap<HeapItem> = BinaryHeap::new();

        far[start] = Some(Rational::zero());
        ways[start] = 1;
        heap.push(HeapItem {
            dist: Rational::zero(),
            node: start,
        });

        while let Some(HeapItem { dist, node: at }) = heap.pop() {
            if done[at] {
                continue;
            }
            if at == end {
                break;
            }
            done[at] = true;

            for &(next, road_idx) in &adj[at] {
                if done[next] {
                    continue;
                }
                let reach = checked_add(dist.clone(), self.roads[road_idx].size.clone())?;
                match &far[next] {
                    None => {
                        far[next] = Some(reach.clone());
                        ways[next] = ways[at];
                        back[next] = Some(at);
                        heap.push(HeapItem {
                            dist: reach,
                            node: next,
                        });
                    }
                    Some(cur) => match reach.cmp(cur) {
                        Ordering::Less => {
                            far[next] = Some(reach.clone());
                            ways[next] = ways[at];
                            back[next] = Some(at);
                            heap.push(HeapItem {
                                dist: reach,
                                node: next,
                            });
                        }
                        Ordering::Equal => {
                            ways[next] = ways[next].saturating_add(ways[at]).min(2);
                        }
                        Ordering::Greater => {}
                    },
                }
            }
        }

        let end_dist = far[end].take().ok_or_else(|| {
            MathError::DomainError(format!(
                "shortest: no way leads from {} to {}.",
                self.names[start], self.names[end]
            ))
        })?;

        if ways[end] > 1 {
            let why = format!(
                "More than one way from {} to {} is the shortest, so a problem cannot ask which it is. Ask for its \
                 length: shortest(\"{}\", \"{}\").length.",
                self.names[start], self.names[end], self.names[start], self.names[end]
            );
            return Ok(Value::Record(BTreeMap::from([
                ("length".into(), Value::Rational(end_dist)),
                ("path".into(), crate::models::withheld(why)),
            ])));
        }

        let mut path = Vec::new();
        let mut cur = end;
        for _ in 0..=n {
            path.push(Value::Text(self.names[cur].clone()));
            if cur == start {
                break;
            }
            cur = back[cur].ok_or_else(|| {
                MathError::DomainError("shortest: failed to reconstruct path.".to_string())
            })?;
        }
        path.reverse();

        let mut out = BTreeMap::new();
        out.insert("length".to_string(), Value::Rational(end_dist));
        out.insert("path".to_string(), Value::List(path));
        Ok(Value::Record(out))
    }

    fn colors(&self) -> Result<Value, MathError> {
        let n = self.names.len();
        if n > MAX_COLOR_VERTICES {
            return Err(MathError::DomainError(
                "colors takes a network of at most 16 places.".to_string(),
            ));
        }

        let mut adj = [0u16; MAX_COLOR_VERTICES];
        let mut has_edge = false;
        for road in &self.roads {
            adj[road.a] |= 1u16 << road.b;
            adj[road.b] |= 1u16 << road.a;
            has_edge = true;
        }

        if !has_edge {
            return Ok(Value::Rational(Rational::one()));
        }

        if is_bipartite(n, &adj) {
            return Ok(Value::Rational(Rational::from_i64(2)));
        }

        let upper = greedy_dsatur_upper(n, &adj);
        if upper <= 3 {
            return Ok(Value::Rational(Rational::from_i64(3)));
        }

        for most in 3..upper {
            if can_color(n, &adj, most)? {
                return Ok(Value::Rational(Rational::from_i64(most as i64)));
            }
        }

        Ok(Value::Rational(Rational::from_i64(upper as i64)))
    }
}

impl Plan {
    fn from_rows(rows: &[Value]) -> Result<Self, MathError> {
        if rows.is_empty() {
            return Err(MathError::DomainError(SCHEDULE_USAGE.to_string()));
        }
        if rows.len() > MAX_JOBS {
            return Err(MathError::DomainError(format!(
                "Schedule accepts at most {MAX_JOBS} jobs."
            )));
        }

        let mut raw_jobs: Vec<(String, Rational, Vec<String>)> = Vec::with_capacity(rows.len());
        let mut name_to_id: HashMap<String, usize> = HashMap::with_capacity(rows.len());
        let mut total_deps = 0usize;

        for row in rows {
            let mut parts = parse_row_parts(row, MAX_JOB_PARTS, SCHEDULE_USAGE, "Schedule")?;
            if parts.len() < 2 || !looks_number(&parts[1]) {
                return Err(MathError::DomainError(SCHEDULE_USAGE.to_string()));
            }

            let name = part_to_trimmed_string(&parts[0], SCHEDULE_USAGE)?;
            if name.is_empty() {
                return Err(MathError::DomainError(SCHEDULE_USAGE.to_string()));
            }
            if name_to_id.contains_key(&name) {
                return Err(MathError::DomainError(format!(
                    "Schedule: the job {name} is given twice."
                )));
            }

            let mut rest_parts = parts.split_off(2);
            let time_part = parts
                .pop()
                .ok_or_else(|| MathError::DomainError(SCHEDULE_USAGE.to_string()))?;
            let time = take_rational(time_part, "Schedule")?;
            if time.is_negative() {
                return Err(MathError::DomainError(format!(
                    "Schedule: the job {name} takes less than no time."
                )));
            }

            let mut after_names = Vec::with_capacity(rest_parts.len());
            for dep_part in rest_parts.drain(..) {
                let dep = part_to_trimmed_string(&dep_part, SCHEDULE_USAGE)?;
                if dep.is_empty() {
                    return Err(MathError::DomainError(SCHEDULE_USAGE.to_string()));
                }
                total_deps += 1;
                if total_deps > MAX_TOTAL_DEPS {
                    return Err(MathError::DomainError(format!(
                        "Schedule accepts at most {MAX_TOTAL_DEPS} total dependencies."
                    )));
                }
                after_names.push(dep);
            }

            let id = raw_jobs.len();
            name_to_id.insert(name.clone(), id);
            raw_jobs.push((name, time, after_names));
        }

        let n = raw_jobs.len();
        let mut jobs: Vec<Job> = Vec::with_capacity(n);
        let mut dependents: Vec<Vec<usize>> = vec![Vec::new(); n];

        for (id, (name, time, after_names)) in raw_jobs.into_iter().enumerate() {
            let mut after = Vec::with_capacity(after_names.len());
            for dep_name in after_names {
                let &dep_id = name_to_id.get(&dep_name).ok_or_else(|| {
                    MathError::DomainError(format!(
                        "Schedule: the job {name} waits on {dep_name}, which is not one of the jobs."
                    ))
                })?;
                after.push(dep_id);
                dependents[dep_id].push(id);
            }
            jobs.push(Job { name, time, after });
        }

        // Iterative post-order DFS for cycle detection and topological order.
        let mut state = vec![0u8; n];
        let mut order = Vec::with_capacity(n);
        let mut stack: Vec<(usize, usize)> = Vec::new();

        for start_id in 0..n {
            if state[start_id] == 2 {
                continue;
            }
            state[start_id] = 1;
            stack.push((start_id, 0));

            while let Some(&mut (curr, ref mut next_idx)) = stack.last_mut() {
                if *next_idx < jobs[curr].after.len() {
                    let dep = jobs[curr].after[*next_idx];
                    *next_idx += 1;
                    match state[dep] {
                        2 => {}
                        1 => {
                            let trail: Vec<&str> = stack
                                .iter()
                                .map(|&(id, _)| jobs[id].name.as_str())
                                .chain(std::iter::once(jobs[dep].name.as_str()))
                                .collect();
                            return Err(MathError::DomainError(format!(
                                "Schedule: these jobs wait on each other in a ring: {}.",
                                trail.join(", ")
                            )));
                        }
                        _ => {
                            state[dep] = 1;
                            stack.push((dep, 0));
                        }
                    }
                } else {
                    state[curr] = 2;
                    order.push(curr);
                    stack.pop();
                }
            }
        }

        let mut start = vec![Rational::zero(); n];
        let mut finish = vec![Rational::zero(); n];
        let mut whole = Rational::zero();

        for &id in &order {
            let mut earliest = Rational::zero();
            for &dep in &jobs[id].after {
                if finish[dep] > earliest {
                    earliest = finish[dep].clone();
                }
            }
            let fin = checked_add(earliest.clone(), jobs[id].time.clone())?;
            if fin > whole {
                whole = fin.clone();
            }
            start[id] = earliest;
            finish[id] = fin;
        }

        let mut late = vec![Rational::zero(); n];
        for &id in order.iter().rev() {
            let mut end = whole.clone();
            for &dep_of in &dependents[id] {
                if late[dep_of] < end {
                    end = late[dep_of].clone();
                }
            }
            late[id] = checked_sub(end, jobs[id].time.clone())?;
        }

        Ok(Self {
            jobs,
            name_to_id,
            order,
            start,
            finish,
            late,
            whole,
        })
    }

    fn job_id(&self, arg: &Value) -> Result<usize, MathError> {
        let name = value_to_name_arg(arg, "Schedule")?;
        self.name_to_id.get(&name).copied().ok_or_else(|| {
            MathError::DomainError(format!("This schedule has no job named \"{name}\"."))
        })
    }

    fn job_record(&self, arg: &Value) -> Result<Value, MathError> {
        let id = self.job_id(arg)?;
        let job = &self.jobs[id];
        let after = job
            .after
            .iter()
            .map(|&dep| Value::Text(self.jobs[dep].name.clone()))
            .collect();

        let mut out = BTreeMap::new();
        out.insert("name".to_string(), Value::Text(job.name.clone()));
        out.insert("time".to_string(), Value::Rational(job.time.clone()));
        out.insert("after".to_string(), Value::List(after));
        out.insert("start".to_string(), Value::Rational(self.start[id].clone()));
        out.insert("late".to_string(), Value::Rational(self.late[id].clone()));
        Ok(Value::Record(out))
    }

    /// Every chain of jobs, each from a job with none before it to one with none after it, as a class lists them to
    /// find the longest by hand.
    fn paths(&self) -> Result<Value, MathError> {
        let mut next = vec![Vec::new(); self.jobs.len()];
        for (id, job) in self.jobs.iter().enumerate() {
            for &before in &job.after {
                next[before].push(id);
            }
        }
        let mut todo: Vec<Vec<usize>> =
            (0..self.jobs.len()).rev().filter(|&id| self.jobs[id].after.is_empty()).map(|id| vec![id]).collect();
        let mut out = Vec::new();
        while let Some(chain) = todo.pop() {
            let last = chain[chain.len() - 1];
            if !next[last].is_empty() {
                todo.extend(next[last].iter().rev().map(|&id| [chain.as_slice(), &[id]].concat()));
            } else if out.len() == 4096 {
                return Err(MathError::DomainError("This schedule has more than 4096 chains of jobs to list.".into()));
            } else {
                out.push(Value::List(chain.iter().map(|&id| Value::Text(self.jobs[id].name.clone())).collect()));
            }
        }
        Ok(Value::List(out))
    }

    fn critical(&self) -> Result<Value, MathError> {
        let zero = Rational::zero();
        let mut tight: Vec<usize> = self
            .order
            .iter()
            .copied()
            .filter(|&id| self.late[id] == self.start[id] && self.jobs[id].time > zero)
            .collect();
        tight.sort_by(|&a, &b| self.start[a].cmp(&self.start[b]));

        let mut is_chain = true;
        for (i, &id) in tight.iter().enumerate() {
            if i == 0 {
                if self.start[id] != zero {
                    is_chain = false;
                    break;
                }
            } else {
                let prev = tight[i - 1];
                if !self.jobs[id].after.contains(&prev) || self.start[id] != self.finish[prev] {
                    is_chain = false;
                    break;
                }
            }
        }

        if !is_chain {
            return Err(MathError::DomainError(
                "More than one chain of jobs is the longest here, so a problem cannot ask which it is. Ask for the time: length()."
                    .to_string(),
            ));
        }

        Ok(Value::List(
            tight
                .into_iter()
                .map(|id| Value::Text(self.jobs[id].name.clone()))
                .collect(),
        ))
    }
}

fn require_arity(
    who: &str,
    method: &str,
    args: &[Value],
    expected: usize,
) -> Result<(), MathError> {
    if args.len() != expected {
        return Err(MathError::DomainError(format!(
            "{who}.{method} expects {expected} argument(s), got {}.",
            args.len()
        )));
    }
    Ok(())
}

pub fn network(rows: &[Value], method: &str, args: &[Value]) -> Result<Value, MathError> {
    let web = Web::from_rows(rows)?;
    match method {
        "placed" => {
            require_arity("Network", method, args, 1)?;
            let id = web.placed_id(&args[0])?;
            Ok(Value::Text(web.names[id].clone()))
        }
        "vertices" => {
            require_arity("Network", method, args, 0)?;
            Ok(web.vertices())
        }
        "degree" => {
            require_arity("Network", method, args, 1)?;
            web.degree(&args[0])
        }
        "odd" => {
            require_arity("Network", method, args, 0)?;
            Ok(web.odd())
        }
        "total" => {
            require_arity("Network", method, args, 0)?;
            web.total()
        }
        "connected" => {
            require_arity("Network", method, args, 0)?;
            Ok(web.connected())
        }
        "tree" => {
            require_arity("Network", method, args, 0)?;
            web.tree()
        }
        "shortest" => {
            require_arity("Network", method, args, 2)?;
            web.shortest(&args[0], &args[1])
        }
        "colors" => {
            require_arity("Network", method, args, 0)?;
            web.colors()
        }
        _ => Err(MathError::DomainError(format!(
            "Network has no method named \"{method}\"."
        ))),
    }
}

pub fn schedule(rows: &[Value], method: &str, args: &[Value]) -> Result<Value, MathError> {
    let plan = Plan::from_rows(rows)?;
    match method {
        "job" => {
            require_arity("Schedule", method, args, 1)?;
            plan.job_record(&args[0])
        }
        "length" => {
            require_arity("Schedule", method, args, 0)?;
            Ok(Value::Rational(plan.whole))
        }
        "start" => {
            require_arity("Schedule", method, args, 1)?;
            let id = plan.job_id(&args[0])?;
            Ok(Value::Rational(plan.start[id].clone()))
        }
        "finish" => {
            require_arity("Schedule", method, args, 1)?;
            let id = plan.job_id(&args[0])?;
            Ok(Value::Rational(plan.finish[id].clone()))
        }
        "late" => {
            require_arity("Schedule", method, args, 1)?;
            let id = plan.job_id(&args[0])?;
            Ok(Value::Rational(plan.late[id].clone()))
        }
        "slack" => {
            require_arity("Schedule", method, args, 1)?;
            let id = plan.job_id(&args[0])?;
            let s = checked_sub(plan.late[id].clone(), plan.start[id].clone())?;
            Ok(Value::Rational(s))
        }
        "critical" => {
            require_arity("Schedule", method, args, 0)?;
            plan.critical()
        }
        "paths" => {
            require_arity("Schedule", method, args, 0)?;
            plan.paths()
        }
        _ => Err(MathError::DomainError(format!(
            "Schedule has no method named \"{method}\"."
        ))),
    }
}
