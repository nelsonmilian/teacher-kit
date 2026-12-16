import ReadBack
import PowerText

namespace TeacherKit.Powers
open Aeneas Aeneas.Std TeacherKit.Wire school school.decimal school.inverse

theorem not_letter {v : U8} (bad : ¬Letter v) : letter v = .ok false := by
  unfold Letter at bad
  simp [letter]
  split_ifs <;> first | rfl | omega | simp; omega

theorem read_power (s : Buffer) :
    inverse.power s = .ok (.Err ()) ∨
    ∃ v d t, inverse.power s = .ok (.Ok ((v,d),t)) ∧
      Letter v ∧ s.val = powerText v d ++ t.val := by
  cases h : s.val with
  | nil =>
    left
    have bad : ¬Letter 0#u8 := by simp [Letter]
    simp [inverse.power,peek h,front,not_letter bad]
  | cons v bs =>
    by_cases hv : Letter v
    · rcases consume (s.drop 1#usize) 94#u8 (by decide) with fail | ⟨more,eq,src⟩
      · left
        simp [inverse.power,first h,letter_true hv,rest h,fail,core.result.Result.Insts.CoreOpsTry.branch,
          core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
      cases hv' : more.val with
      | nil =>
        left
        simp [inverse.power,first h,letter_true hv,rest h,eq,peek hv',front,
          core.result.Result.Insts.CoreOpsTry.branch]
        rfl
      | cons c tail =>
        rw [dropped h,hv'] at src
        by_cases sq : c = 50#u8
        · subst c
          obtain ⟨t,ok,last⟩ := power_ok hv .Square (s := s) (t := tail) (by rw [h,src]; rfl)
          exact .inr ⟨v,.Square,t,ok,hv,by rw [last,src]; rfl⟩
        by_cases cu : c = 51#u8
        · subst c
          obtain ⟨t,ok,last⟩ := power_ok hv .Cube (s := s) (t := tail) (by rw [h,src]; rfl)
          exact .inr ⟨v,.Cube,t,ok,hv,by rw [last,src]; rfl⟩
        left
        simp [inverse.power,first h,letter_true hv,rest h,eq,first hv',
          core.result.Result.Insts.CoreOpsTry.branch]
        split <;> first | contradiction | rfl
    · left; simp [inverse.power,first h,not_letter hv]

theorem read_integer (s : Buffer) :
    inverse.integer s = .ok (.Err ()) ∨
    ∃ neg n rem, inverse.integer s = .ok (.Ok ((neg,n),rem)) ∧ s.val = target neg n ++ rem.val := by
  obtain ⟨c,body,hc,hb,orig⟩ := optional_sign s
  rcases read_unsigned body with bad | ⟨n,rem,ok,text,_⟩
  · left
    simp [inverse.integer,hc,hb,bad,core.result.Result.Insts.CoreOpsTry.branch,
      core.result.Result.Insts.CoreOpsTry_traitFromResidualResult.from_residual]
  by_cases bound : U32.rMax < n.val
  · left; simp [inverse.integer,hc,hb,ok,lift,core.result.Result.Insts.CoreOpsTry.branch,bound]
  refine .inr ⟨decide (c = 45#u8),UScalar.cast .U32 n,rem,?_,?_⟩
  · simp [inverse.integer,hc,hb,ok,lift,core.result.Result.Insts.CoreOpsTry.branch,bound]
  · have cast : (UScalar.cast .U32 n).val = n.val := by
      simp only [UScalar.cast, UScalar.val, BitVec.truncate_eq_setWidth, BitVec.toNat_setWidth]
      change n.val % 4294967296 = n.val
      change ¬4294967295 < n.val at bound
      exact Nat.mod_eq_of_lt (by omega)
    by_cases eq : c = 45#u8 <;> simp [orig,target,cast,eq,text]

#print axioms not_letter
#print axioms read_power
#print axioms read_integer
end TeacherKit.Powers
