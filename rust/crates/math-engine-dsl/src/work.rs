//! Bounded opt-in typed work trace captured during DSL evaluation.
use std::collections::BTreeSet;

use math_engine_core::{Rational, Value, Writing};
use serde::{Deserialize, Serialize};

use crate::DslError;

pub const MAX_WORK_NODES: usize = 128;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub struct NodeId(pub usize);

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum RewriteKind {
    Simplest,
    Mixed,
    Improper,
    Over,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum WorkOp {
    GivenRoot,
    Given {
        name: String,
        value: Rational,
        source: Option<NodeId>,
    },
    Literal {
        value: Value,
    },
    MakeFraction {
        top: NodeId,
        bottom: NodeId,
        result: Writing,
    },
    AddLikeFractions {
        left: NodeId,
        right: NodeId,
        result: Writing,
    },
    Rewrite {
        input: NodeId,
        kind: RewriteKind,
        arg: Option<NodeId>,
        result: Writing,
    },
    Other {
        label: String,
        inputs: Vec<NodeId>,
        result: Value,
    },
    Opaque {
        label: String,
        inputs: Vec<NodeId>,
    },
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct WorkGraph {
    pub nodes: Vec<WorkOp>,
    pub root: Option<NodeId>,
    pub bindings: Vec<Binding>,
    pub used_keep: bool,
}

/// Two names may refer to one operation. Each binding must be read independently.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Binding {
    pub node: NodeId,
    pub read: bool,
}

impl WorkGraph {
    pub fn bind(&mut self, node: NodeId) -> usize {
        let index = self.bindings.len();
        self.bindings.push(Binding { node, read: false });
        index
    }

    pub fn push(&mut self, op: WorkOp) -> Result<NodeId, DslError> {
        if self.nodes.len() >= MAX_WORK_NODES {
            return Err(DslError::Runtime("typed work trace exceeded limit".into()));
        }
        let id = NodeId(self.nodes.len());
        self.nodes.push(op);
        Ok(id)
    }

    pub fn get(&self, id: NodeId) -> Option<&WorkOp> {
        self.nodes.get(id.0)
    }

    pub fn reachable(&self, root: NodeId) -> BTreeSet<NodeId> {
        let mut seen = BTreeSet::new();
        let mut stack = vec![root];
        while let Some(id) = stack.pop() {
            if !seen.insert(id) {
                continue;
            }
            if let Some(op) = self.nodes.get(id.0) {
                match op {
                    WorkOp::Given { source, .. } => {
                        if let Some(s) = source {
                            stack.push(*s);
                        }
                    }
                    WorkOp::GivenRoot | WorkOp::Literal { .. } => {}
                    WorkOp::MakeFraction { top, bottom, .. } => {
                        stack.push(*top);
                        stack.push(*bottom);
                    }
                    WorkOp::AddLikeFractions { left, right, .. } => {
                        stack.push(*left);
                        stack.push(*right);
                    }
                    WorkOp::Rewrite { input, arg, .. } => {
                        stack.push(*input);
                        if let Some(a) = arg {
                            stack.push(*a);
                        }
                    }
                    WorkOp::Other { inputs, .. } | WorkOp::Opaque { inputs, .. } => {
                        stack.extend(inputs.iter().copied());
                    }
                }
            }
        }
        seen
    }
}
