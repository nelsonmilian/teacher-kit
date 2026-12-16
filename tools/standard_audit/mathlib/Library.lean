import Mathlib.Algebra.Order.Field.Basic
import Mathlib.Data.Rat.Lemmas
import Mathlib.Data.Nat.Prime.Basic
import Mathlib.Data.Finset.Card
import Mathlib.Algebra.BigOperators.Group.Finset.Basic
import Mathlib.Topology.Instances.NNReal.Lemmas
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Ring
import Mathlib.Data.Rat.Floor
import Mathlib.Data.Nat.Choose.Basic
import Mathlib.Data.List.MinMax
import Mathlib.Logic.Function.Basic
import Mathlib.Order.Interval.Set.Basic

/- Use declarations from the upstream library directly. The runner associates
   each block with the listed capabilities and checks the reported axioms. -/

local macro "#library_fact " fact:ident : command => `(
  #check $fact
  #print axioms $fact)

-- Used by count
#library_fact Finset.card_insert_of_notMem
#library_fact Finset.card_union_of_disjoint
#library_fact Finset.card_bij

-- Used by place divide.remainder
#library_fact Nat.div_add_mod
#library_fact Nat.mod_lt

-- Used by represent equivalence
#library_fact Rat.mkRat_eq_div

-- Used by represent
#library_fact Rat.cast_def
#library_fact Rat.divInt_eq_div
#library_fact Rat.num_ne_zero
#library_fact Rat.den_inv_of_ne_zero

-- Used by order
#library_fact div_le_div_iff₀
#library_fact div_lt_div_iff₀
#library_fact mul_lt_mul_of_pos_left
#library_fact mul_le_mul_of_nonneg_left
#library_fact List.min_mem
#library_fact List.max_mem

-- Used by order ratio equivalence
#library_fact div_eq_div_iff

-- Used by order summary
#library_fact List.le_max_of_mem
#library_fact List.min_le_of_mem

-- Used by add
#library_fact div_add_div
#library_fact div_sub_div
#library_fact add_comm
#library_fact add_assoc
#library_fact sub_add_cancel

-- Used by multiply
#library_fact div_mul_div_comm
#library_fact div_div_div_comm
#library_fact div_eq_mul_inv
#library_fact mul_assoc
#library_fact mul_comm

-- Used by divide.remainder
#library_fact Nat.dvd_iff_mod_eq_zero

-- Used by factors
#library_fact Nat.gcd_dvd_left
#library_fact Nat.dvd_gcd
#library_fact Nat.lcm_dvd
#library_fact Nat.dvd_prime
#library_fact Nat.Prime.dvd_mul

-- Used by absolute
#library_fact abs_of_nonneg
#library_fact abs_of_neg
#library_fact abs_sub_comm
#library_fact abs_sub_le_iff

-- Used by ratio
#library_fact div_mul_cancel₀

-- Used by percent
#library_fact mul_div_assoc

-- Used by percent linear.solve
#library_fact mul_div_cancel₀

-- Used by linear.solve
#library_fact mul_inv_cancel_right₀

-- Used by expr linear.step
#library_fact inv_ne_zero

-- Used by expr
#library_fact Rat.cast_zero
#library_fact Rat.cast_one
#library_fact Rat.cast_eq_zero
#library_fact Rat.cast_add
#library_fact Rat.cast_sub
#library_fact Rat.cast_neg
#library_fact Rat.cast_mul
#library_fact Rat.cast_inv
#library_fact Rat.cast_div

-- Used by rewrite
#library_fact mul_add
#library_fact mul_sub
#library_fact add_mul
#library_fact sub_mul
#library_fact sub_eq_add_neg

-- Used by missing linear.solve
#library_fact sub_eq_iff_eq_add

-- Used by missing linear.balance
#library_fact eq_sub_iff_add_eq

-- Used by missing
#library_fact eq_div_iff
#library_fact div_eq_iff
#library_fact eq_mul_inv_iff_mul_eq₀

-- Used by power scientific
#library_fact pow_add
#library_fact pow_mul
#library_fact mul_pow
#library_fact div_pow

-- Used by power
#library_fact pow_zero

-- Used by power roots.solve
#library_fact NNReal.powOrderIso
#library_fact OrderIso.symm_apply_eq
#library_fact pow_eq_zero_iff

-- Used by order linear.ray
#library_fact Rat.cast_nonneg
#library_fact Rat.cast_nonpos
#library_fact Rat.cast_lt_zero
#library_fact Rat.cast_pos

-- Used by linear.step linear.ray
#library_fact mul_lt_mul_right_of_neg
#library_fact mul_le_mul_right_of_neg
#library_fact mul_lt_mul_iff_left₀
#library_fact mul_le_mul_iff_left₀

-- Used by linear.ray
#library_fact inv_lt_zero
#library_fact le_div_iff₀
#library_fact le_div_iff_of_neg
#library_fact lt_div_iff₀
#library_fact lt_div_iff_of_neg
#library_fact div_le_iff_of_neg
#library_fact div_lt_iff_of_neg
#library_fact Set.mem_Ici
#library_fact Set.mem_Iio
#library_fact Set.mem_Ioi
#library_fact Set.mem_Iic

-- Used by linear.ray compound function
#library_fact Set.mem_Icc

-- Used by roots.solve
#library_fact mul_div_cancel_left₀
#library_fact neg_sq
#library_fact neg_eq_self
#library_fact sq_eq_sq₀
#library_fact Odd.pow_inj
#library_fact sq_eq_sq_iff_eq_or_eq_neg
#library_fact pow_left_inj₀

-- Used by compound
#library_fact Set.mem_union
#library_fact Set.mem_inter_iff
#library_fact Set.mem_compl_iff
#library_fact Set.Icc_subset_Icc

-- Used by frequency
#library_fact Finset.sum_const
#library_fact Finset.sum_add_distrib

-- Used by summary sequence
#library_fact Finset.sum_range_succ

-- Used by summary
#library_fact List.sum_append

-- Used by sets
#library_fact Set.ext
#library_fact Set.subset_def
#library_fact Set.mem_sdiff

-- Used by logic
#library_fact not_and_or
#library_fact not_or
#library_fact imp_iff_not_or

-- Used by linear.balance
#library_fact sub_eq_sub_iff_add_eq_add

-- Used by linear.step
#library_fact mul_left_inj'
#library_fact mul_eq_mul_left_iff
#library_fact add_left_cancel_iff

-- Used by function
#library_fact Set.mem_range
#library_fact MonotoneOn.comp
#library_fact StrictMono.injective

-- Used by function transform.function
#library_fact Function.comp_apply

-- Used by compose
#library_fact Function.Injective.comp
#library_fact Function.LeftInverse.injective
#library_fact Function.leftInverse_invFun

-- Used by compose transform.function
#library_fact Set.image_comp

-- Used by transform.function
#library_fact Monotone.comp

-- Used by round
#library_fact Int.floor_eq_iff
#library_fact Int.floor_le
#library_fact Rat.floor_def

-- Used by enumerate
#library_fact Nat.choose_succ_succ
#library_fact Nat.choose_zero_right
#library_fact Nat.choose_self

-- Used by truth
#library_fact decide_eq_true_eq

-- Used by polynomial rewrite
#library_fact pow_two
#library_fact add_sq
#library_fact sub_sq
#library_fact sq_sub_sq

-- Used by polynomial quadratic real.order
#library_fact sq_nonneg
