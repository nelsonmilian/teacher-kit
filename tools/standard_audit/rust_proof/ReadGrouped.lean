import ReadNumbers
import Syntax

namespace TeacherKit.Accept
open Aeneas Aeneas.Std TeacherKit.Wire school school.canonical school.decimal

inductive Appends : Chain → Change → Chain → Prop
  | first : Appends .X a (.One a)
  | second : Appends (.One a) b (.Two a b)

/-- A written binary operation keeps its operands in their original order.
    In particular subtracting x from a number has a separate constructor. -/
inductive Joined : Side → U8 → Side → Side → Prop
  | add : Appends p ⟨.Add,n⟩ q → Joined (.Variable p) 43#u8 (.Number n) (.Variable q)
  | sub : Appends p ⟨.Sub,n⟩ q → Joined (.Variable p) 45#u8 (.Number n) (.Variable q)
  | mul : Appends p ⟨.Mul,n⟩ q → Joined (.Variable p) 42#u8 (.Number n) (.Variable q)
  | div : Appends p ⟨.Div,n⟩ q → Joined (.Variable p) 47#u8 (.Number n) (.Variable q)
  | addLeft : Appends p ⟨.AddLeft,n⟩ q → Joined (.Number n) 43#u8 (.Variable p) (.Variable q)
  | subLeft : Appends p ⟨.SubLeft,n⟩ q → Joined (.Number n) 45#u8 (.Variable p) (.Variable q)
  | mulLeft : Appends p ⟨.MulLeft,n⟩ q → Joined (.Number n) 42#u8 (.Variable p) (.Variable q)

theorem read_join (l : Side) (op : U8) (r : Side) :
    canonical.join l op r = .ok (.Err ()) ∨
    ∃ z, canonical.join l op r = .ok (.Ok z) ∧ Joined l op r z := by
  cases l <;> cases r <;> try exact .inl rfl
  all_goals
    rename_i a b
    simp only [canonical.join]
    split
    all_goals
      first
      | exact .inl rfl
      | cases a <;> cases b <;>
        first | exact .inl rfl | (refine .inr ⟨_, rfl, ?_⟩; constructor; constructor)

/-- A grouped side must consist of a literal, x or an explicitly parenthesized
    binary operation. The grammar does not refer to the generated reader. -/
inductive Grouped : Side → Bytes → Prop
  | x : Grouped (.Variable .X) [120#u8]
  | number : Valid n → Grouped (.Number n) (40#u8 :: (fraction n ++ [41#u8]))
  | binary : Grouped l a → Grouped r b → Joined l op r z → Grouped z (wrap a op b)

attribute [local simp] core.result.Result.Insts.CoreOpsTry.branch
  core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual

def ReadGrouped (fuel : U8) (s : Buffer) :=
  side s fuel = .ok (.Err ()) ∨
  ∃ z rem b, side s fuel = .ok (.Ok (z,rem)) ∧ Grouped z b ∧ s.val = b ++ rem.val

theorem fuel_pred {fuel : U8} (pos : 0 < fuel.val) :
    ∃ sub : U8, fuel - 1#u8 = Result.ok sub ∧ sub.val = fuel.val - 1 := by
  let sub := U8.ofNat (fuel.val - 1) (by
    change _ ≤ 255; have limitFuel : fuel.val < 256 := fuel.hBounds; omega)
  have cut : fuel - 1#u8 = Result.ok sub := by
    change UScalar.sub .. = _
    simp only [UScalar.sub, show (1#u8).val = 1 from rfl]
    rw [ite_eq_right (by omega)]
    apply congrArg Result.ok
    apply UScalar.eq_of_val_eq
    change (fuel.val - 1) % 256 = sub.val
    have limitFuel : fuel.val < 256 := fuel.hBounds
    simp [sub,Nat.mod_eq_of_lt (show fuel.val - 1 < 256 by omega)]
  exact ⟨sub,cut,by simp [sub]⟩

theorem read_side (fuel : U8) (s : Buffer) : ReadGrouped fuel s := by
  induction fuel using WellFounded.induction (measure (fun a : U8 => a.val)).wf generalizing s with
  | h fuel ih =>
    unfold ReadGrouped
    have hs := peek (s := s) rfl
    by_cases x : front s.val = 120#u8
    · have src := split_byte x (by decide)
      refine .inr ⟨_,s.drop 1#usize,_,?_,.x,src⟩
      rw [side.eq_def]; simp [hs,x,rest src]
    rcases consume s 40#u8 (by decide) with fail | ⟨t,openPar,ss⟩
    · left; rw [side.eq_def]; simp [hs,x,fail]
    have ht := peek (s := t) rfl
    by_cases nest : front t.val = 40#u8 ∨ front t.val = 120#u8
    · by_cases z : fuel = 0#u8
      · left; rw [side.eq_def]
        rcases nest with fc|fc <;>
          simp [hs,x,openPar,ht,fc,z] <;>
          split <;> first | contradiction | simp
      have pos : 0 < fuel.val := by rw [UScalar.eq_equiv] at z; simp at z; omega
      obtain ⟨sub,cut,subVal⟩ := fuel_pred pos
      have less : (measure (fun a : U8 => a.val)).rel sub fuel := by
        change sub.val < fuel.val; omega
      rcases ih sub less t with miss | ⟨l,u,a,hl,gl,st⟩
      · left; rw [side.eq_def]
        rcases nest with fc|fc <;>
          simp [hs,x,openPar,ht,fc,z,cut,miss] <;>
          split <;> first | contradiction | simp
      cases su : u.val with
      | nil =>
        left; rw [side.eq_def]
        rcases nest with fc|fc <;>
          simp [hs,x,openPar,ht,fc,z,cut,hl,su] <;>
          split <;> first | contradiction | simp
      | cons op tailBytes =>
        rcases ih sub less (u.drop 1#usize) with miss | ⟨r,v,b,hr,gr,sv⟩
        · left; rw [side.eq_def]
          rcases nest with fc|fc <;>
            simp [hs,x,openPar,ht,fc,z,cut,hl,su,first su,rest su,miss] <;>
            split <;> first | contradiction | simp
        rcases read_join l op r with miss | ⟨out,comb,join⟩
        · left; rw [side.eq_def]
          rcases nest with fc|fc <;>
            simp [hs,x,openPar,ht,fc,z,cut,hl,su,first su,rest su,hr,miss] <;>
            split <;> first | contradiction | simp
        rcases consume v 41#u8 (by decide) with miss | ⟨rem,closePar,sc⟩
        · left; rw [side.eq_def]
          rcases nest with fc|fc <;>
            simp [hs,x,openPar,ht,fc,z,cut,hl,su,first su,rest su,hr,comb,miss] <;>
            split <;> first | contradiction | simp
        refine .inr ⟨out,rem,_,?_,.binary gl gr join,?_⟩
        · rw [side.eq_def]
          rcases nest with fc|fc <;>
            simp [hs,x,openPar,ht,fc,z,cut,hl,su,first su,rest su,hr,comb,closePar] <;>
            split <;> first | contradiction | simp
        · rw [dropped su] at sv
          simp [ss,st,su,sv,sc,wrap]
    · rcases read_literal t with miss | ⟨n,rem,ok,v,src⟩
      · left; rw [side.eq_def]; simp [hs,x,openPar,ht,miss]; split <;> first | grind | simp
      refine .inr ⟨_,rem,_,?_,.number v,?_⟩
      · rw [side.eq_def]; simp [hs,x,openPar,ht,ok]; split <;> first | grind | simp
      · simp [ss,src]

#print axioms fuel_pred
#print axioms read_side
#print axioms read_join
end TeacherKit.Accept
