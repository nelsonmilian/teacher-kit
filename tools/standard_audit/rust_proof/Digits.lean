import School
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith

/-! The whole numbers under the kit's own fractions: digits in base 2^32, least digit first. Each
theorem here reads: whatever the Rust function returns is the exact result. -/

namespace TeacherKit.Digits
open Aeneas Aeneas.Std Result ControlFlow school

/-- The number that a list of digits means. -/
def value : List U32 → Nat
  | [] => 0
  | d :: ds => d.val + 4294967296 * value ds

/-- The digit at a place, which is zero past the end. -/
def place (l : List U32) (i : Nat) : Nat := (l[i]?.map (·.val)).getD 0

theorem value_append (l : List U32) (d : U32) :
    value (l ++ [d]) = value l + d.val * 4294967296 ^ l.length := by
  induction l with
  | nil => simp [value]
  | cons x xs ih => simp only [List.cons_append, value, ih, List.length_cons]; ring

theorem value_lt (l : List U32) : value l < 4294967296 ^ l.length := by
  induction l with
  | nil => simp [value]
  | cons x xs ih =>
    have hx : x.val < 4294967296 := by scalar_tac
    simp only [value, List.length_cons, pow_succ]
    nlinarith

theorem value_take_succ (l : List U32) (i : Nat) :
    value (l.take (i + 1)) = value (l.take i) + place l i * 4294967296 ^ i := by
  induction l generalizing i with
  | nil => simp [value, place]
  | cons x xs ih =>
    cases i with
    | zero => simp [value, place]
    | succ k =>
      have e : place (x :: xs) (k + 1) = place xs k := by simp [place]
      simp only [List.take_succ_cons, value, ih k, e, pow_succ]
      ring

theorem value_take_all (l : List U32) (n : Nat) (h : l.length ≤ n) : value (l.take n) = value l := by
  rw [List.take_of_length_le h]

/-- A step of a `do` block that returned: its first action returned too. -/
theorem bind_ok {α β : Type} {x : Result α} {f : α → Result β} {b : β} (h : (x >>= f) = .ok b) :
    ∃ a, x = .ok a ∧ f a = .ok b := by
  cases x with
  | ret a => exact ⟨a, rfl, by simpa using h⟩
  | vis i k => simp [vis_not_ok] at h
  | div => simp [div_not_ok] at h

/-- What a library specification says about the value an action returned. -/
theorem ok_of_spec {α : Type} {m : Result α} {p : α → Prop} (h : m ⦃ p ⦄) {a : α} (e : m = .ok a) : p a := by
  rw [e] at h
  simpa using h

/-- A loop that returned, with a measure that falls on every turn: an invariant of the body that holds
at the start gives the body's promise at the end. -/
theorem loop_ok {α β : Type} (measure : α → Nat) (inv : α → Prop) (post : β → Prop)
    (body : α → Result (ControlFlow α β))
    (turn : ∀ x, inv x → ∀ r, body x = .ok r →
      match r with
      | .done y => post y
      | .cont x' => inv x' ∧ measure x' < measure x)
    (x : α) (hx : inv x) (y : β) (h : loop body x = .ok y) : post y := by
  induction hm : measure x using Nat.strong_induction_on generalizing x with
  | _ n ih =>
    unfold loop at h
    obtain ⟨r, hr, h⟩ := bind_ok h
    have s := turn x hx r hr
    cases r with
    | cont x' => exact ih _ (hm ▸ s.2) x' s.1 h rfl
    | done z =>
      rw [Result.ok.injEq] at h
      exact h ▸ s

theorem ok_of_exists {α : Type} {m : Result α} {p : α → Prop} (h : ∃ z, m = .ok z ∧ p z) {a : α}
    (e : m = .ok a) : p a := by
  obtain ⟨z, hz, pz⟩ := h
  rw [hz, Result.ok.injEq] at e
  exact e ▸ pz

theorem lift_ok {α : Type} {x a : α} (h : lift x = .ok a) : a = x := by
  rw [lift, Result.ok.injEq] at h
  exact h.symm

/-- Appending to a growable array either fails for lack of room or appends. -/
theorem push_ok {α : Type} {v w : alloc.vec.Vec α} {x : α} (h : v.push x = .ok w) : w.val = v.val ++ [x] := by
  unfold alloc.vec.Vec.push at h
  simp only at h
  split at h
  · rw [Result.ok.injEq] at h
    subst h
    simp
  · simp [fail_not_ok] at h

theorem digit_ok {a : Slice U32} {i : Usize} {d : U32} (h : fraction.digit a i = .ok d) :
    d.val = place a.val i.val := by
  unfold fraction.digit at h
  simp only at h
  split at h
  · rename_i lt
    have hb : i.val < a.length := by scalar_tac
    have e := ok_of_spec (Slice.index_usize_spec a i hb) h
    subst e
    simp [place, hb]
  · rename_i ge
    rw [Result.ok.injEq] at h
    subst h
    have hb : a.length ≤ i.val := by scalar_tac
    simp [place, hb]

theorem longer_ok {a b : Slice U32} {n : Usize} (h : fraction.longer a b = .ok n) :
    a.length ≤ n.val ∧ b.length ≤ n.val := by
  unfold fraction.longer at h
  simp only at h
  split at h <;> rw [Result.ok.injEq] at h <;> subst h <;> constructor <;> scalar_tac

/-- A digit and the carry above it put back together. -/
theorem split_digit (t P : Nat) : t % 4294967296 * P + t / 4294967296 * (P * 4294967296) = t * P := by
  have key : t % 4294967296 + 4294967296 * (t / 4294967296) = t := Nat.mod_add_div t 4294967296
  calc t % 4294967296 * P + t / 4294967296 * (P * 4294967296)
      = (t % 4294967296 + 4294967296 * (t / 4294967296)) * P := by ring
    _ = t * P := by rw [key]

theorem sum_loop_ok {a b : Slice U32} {n : Usize} {out : alloc.vec.Vec U32} {carry : U32} {i : Usize}
    {out' : alloc.vec.Vec U32} {carry' : U32}
    (hlen : out.length = i.val) (hi : i.val ≤ n.val)
    (hv : value out.val + carry.val * 4294967296 ^ i.val =
      value (a.val.take i.val) + value (b.val.take i.val))
    (h : fraction.sum_loop a b n out carry i = .ok (out', carry')) :
    out'.length = n.val ∧ value out'.val + carry'.val * 4294967296 ^ n.val =
      value (a.val.take n.val) + value (b.val.take n.val) := by
  unfold fraction.sum_loop at h
  refine loop_ok (α := alloc.vec.Vec U32 × U32 × Usize) (β := alloc.vec.Vec U32 × U32)
    (fun s => n.val - s.2.2.val)
    (fun s => s.1.length = s.2.2.val ∧ s.2.2.val ≤ n.val ∧
      value s.1.val + s.2.1.val * 4294967296 ^ s.2.2.val =
        value (a.val.take s.2.2.val) + value (b.val.take s.2.2.val))
    (fun r => r.1.length = n.val ∧ value r.1.val + r.2.val * 4294967296 ^ n.val =
      value (a.val.take n.val) + value (b.val.take n.val))
    _ ?_ (out, carry, i) ⟨hlen, hi, hv⟩ (out', carry') h
  rintro ⟨out, carry, i⟩ ⟨hlen, hi, hv⟩ r h
  simp only at hlen hi hv h
  unfold fraction.sum_loop.body at h
  split at h
  · rename_i lt
    obtain ⟨d1, h1, h⟩ := bind_ok h
    have e1 := digit_ok h1
    obtain ⟨c1, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨d2, h2, h⟩ := bind_ok h
    have e2 := digit_ok h2
    obtain ⟨c2, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨s, hs, h⟩ := bind_ok h
    have es := ok_of_spec (U64.add_spec (by scalar_tac)) hs
    obtain ⟨c3, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨t, ht, h⟩ := bind_ok h
    have et := ok_of_spec (U64.add_spec (by scalar_tac)) ht
    obtain ⟨lo, hlo, h⟩ := bind_ok h
    have elo := ok_of_spec (U64.rem_spec t (by decide)) hlo
    obtain ⟨lo32, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨out1, ho, h⟩ := bind_ok h
    have eo := push_ok ho
    obtain ⟨hi', hhi, h⟩ := bind_ok h
    have ehi := ok_of_spec (U64.div_spec t (by decide)) hhi
    obtain ⟨hi32, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨i', hi1, h⟩ := bind_ok h
    have ei := ok_of_spec (Usize.add_spec (by scalar_tac)) hi1
    rw [Result.ok.injEq] at h
    subst h
    have tv : t.val = d1.val + d2.val + carry.val := by scalar_tac
    have lov : (UScalar.cast UScalarTy.U32 lo).val = t.val % 4294967296 := by
      rw [UScalar.cast_val_eq]
      scalar_tac
    have hiv : (UScalar.cast UScalarTy.U32 hi').val = t.val / 4294967296 := by
      rw [UScalar.cast_val_eq]
      scalar_tac
    have iv : i'.val = i.val + 1 := by scalar_tac
    have ilt : i.val < n.val := by scalar_tac
    simp only
    refine ⟨⟨?_, ?_, ?_⟩, ?_⟩
    · simp [eo, hlen, iv]
    · omega
    · have hl : out.val.length = i.val := hlen
      rw [eo, value_append, hl, lov, hiv, iv, value_take_succ, value_take_succ, pow_succ, ← e1, ← e2]
      have key := split_digit t.val (4294967296 ^ i.val)
      rw [tv] at key ⊢
      linarith [key, hv]
    · omega
  · rename_i ge
    rw [Result.ok.injEq] at h
    subst h
    have e : i.val = n.val := by scalar_tac
    simp only
    rw [← e]
    exact ⟨hlen, hv⟩

/-- Whatever the Rust addition returns means the sum. -/
theorem sum_ok {a b : Slice U32} {out : alloc.vec.Vec U32} (h : fraction.sum a b = .ok out) :
    value out.val = value a.val + value b.val := by
  unfold fraction.sum at h
  obtain ⟨n, hn, h⟩ := bind_ok h
  have ln := longer_ok hn
  obtain ⟨⟨o, c⟩, hl, h⟩ := bind_ok h
  have inv := sum_loop_ok (by simp) (by scalar_tac) (by simp [value]) hl
  have ol : o.val.length = n.val := inv.1
  rw [push_ok h, value_append, ol, inv.2, value_take_all _ _ ln.1, value_take_all _ _ ln.2]

theorem difference_loop_ok {a b : Slice U32} {n : Usize} {out : alloc.vec.Vec U32} {borrow : Bool} {i : Usize}
    {out' : alloc.vec.Vec U32} {borrow' : Bool}
    (hlen : out.length = i.val) (hi : i.val ≤ n.val)
    (hv : value out.val + value (b.val.take i.val) =
      value (a.val.take i.val) + borrow.toNat * 4294967296 ^ i.val)
    (h : fraction.difference_loop a b n out borrow i = .ok (out', borrow')) :
    out'.length = n.val ∧ value out'.val + value (b.val.take n.val) =
      value (a.val.take n.val) + borrow'.toNat * 4294967296 ^ n.val := by
  unfold fraction.difference_loop at h
  refine loop_ok (α := alloc.vec.Vec U32 × Bool × Usize) (β := alloc.vec.Vec U32 × Bool)
    (fun s => n.val - s.2.2.val)
    (fun s => s.1.length = s.2.2.val ∧ s.2.2.val ≤ n.val ∧
      value s.1.val + value (b.val.take s.2.2.val) =
        value (a.val.take s.2.2.val) + s.2.1.toNat * 4294967296 ^ s.2.2.val)
    (fun r => r.1.length = n.val ∧ value r.1.val + value (b.val.take n.val) =
      value (a.val.take n.val) + r.2.toNat * 4294967296 ^ n.val)
    _ ?_ (out, borrow, i) ⟨hlen, hi, hv⟩ (out', borrow') h
  rintro ⟨out, borrow, i⟩ ⟨hlen, hi, hv⟩ r h
  simp only at hlen hi hv h
  unfold fraction.difference_loop.body at h
  split at h
  · rename_i lt
    obtain ⟨d1, h1, h⟩ := bind_ok h
    have e1 := digit_ok h1
    obtain ⟨c1, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨d2, h2, h⟩ := bind_ok h
    have e2 := digit_ok h2
    obtain ⟨c2, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨one, h4, h⟩ := bind_ok h
    have e4 : one.val = borrow.toNat := by
      cases borrow <;> simp at h4 <;> subst h4 <;> rfl
    obtain ⟨tk, htk, h⟩ := bind_ok h
    have etk := ok_of_spec (U64.add_spec (by cases borrow <;> scalar_tac)) htk
    obtain ⟨⟨out1, borrow1⟩, hp, h⟩ := bind_ok h
    obtain ⟨i', hi1, h⟩ := bind_ok h
    have ei := ok_of_spec (Usize.add_spec (by scalar_tac)) hi1
    rw [Result.ok.injEq] at h
    subst h
    have iv : i'.val = i.val + 1 := by scalar_tac
    have ilt : i.val < n.val := by scalar_tac
    have hl : out.val.length = i.val := hlen
    have b1 : d1.val < 4294967296 := by scalar_tac
    have b2 : d2.val < 4294967296 := by scalar_tac
    have bb : borrow.toNat ≤ 1 := by cases borrow <;> simp
    have hv1 : (UScalar.cast UScalarTy.U64 d1).val = d1.val := by scalar_tac
    have hv2 : tk.val = d2.val + borrow.toNat := by scalar_tac
    simp only
    split at hp
    · rename_i less
      obtain ⟨up, hup, hp⟩ := bind_ok hp
      have eup := ok_of_spec (U64.add_spec (by scalar_tac)) hup
      obtain ⟨df, hdf, hp⟩ := bind_ok hp
      have edf := ok_of_spec (U64.sub_spec (by scalar_tac)) hdf
      obtain ⟨c3, hc, hp⟩ := bind_ok hp
      obtain rfl := lift_ok hc
      obtain ⟨out2, ho, hp⟩ := bind_ok hp
      have eo := push_ok ho
      rw [Result.ok.injEq, Prod.mk.injEq] at hp
      obtain ⟨rfl, rfl⟩ := hp
      have lv : d1.val < tk.val := by scalar_tac
      have dv : df.val + tk.val = d1.val + 4294967296 := by scalar_tac
      have cv : (UScalar.cast UScalarTy.U32 df).val = df.val := by
        rw [UScalar.cast_val_eq]
        scalar_tac
      refine ⟨⟨?_, ?_, ?_⟩, ?_⟩
      · simp [eo, hl, iv]
      · omega
      · rw [eo, value_append, hl, cv, iv, value_take_succ, value_take_succ, pow_succ, ← e1, ← e2]
        have key : df.val * 4294967296 ^ i.val + tk.val * 4294967296 ^ i.val =
            (d1.val + 4294967296) * 4294967296 ^ i.val := by rw [← add_mul, dv]
        rw [hv2] at key
        simp only [Bool.toNat_true]
        linarith [key, hv]
      · omega
    · rename_i geq
      obtain ⟨df, hdf, hp⟩ := bind_ok hp
      have edf := ok_of_spec (U64.sub_spec (by scalar_tac)) hdf
      obtain ⟨c3, hc, hp⟩ := bind_ok hp
      obtain rfl := lift_ok hc
      obtain ⟨out2, ho, hp⟩ := bind_ok hp
      have eo := push_ok ho
      rw [Result.ok.injEq, Prod.mk.injEq] at hp
      obtain ⟨rfl, rfl⟩ := hp
      have dv : df.val + tk.val = d1.val := by scalar_tac
      have cv : (UScalar.cast UScalarTy.U32 df).val = df.val := by
        rw [UScalar.cast_val_eq]
        scalar_tac
      refine ⟨⟨?_, ?_, ?_⟩, ?_⟩
      · simp [eo, hl, iv]
      · omega
      · rw [eo, value_append, hl, cv, iv, value_take_succ, value_take_succ, pow_succ, ← e1, ← e2]
        have key : df.val * 4294967296 ^ i.val + tk.val * 4294967296 ^ i.val =
            d1.val * 4294967296 ^ i.val := by rw [← add_mul, dv]
        rw [hv2] at key
        simp only [Bool.toNat_false]
        linarith [key, hv]
      · omega
  · rename_i ge
    rw [Result.ok.injEq] at h
    subst h
    have e : i.val = n.val := by scalar_tac
    simp only
    rw [← e]
    exact ⟨hlen, hv⟩

/-- Whatever the Rust subtraction returns: with the flag off the digits mean the difference, and the
flag is on only when the first number is the smaller one. -/
theorem difference_ok {a b : Slice U32} {out : alloc.vec.Vec U32} {behind : Bool}
    (h : fraction.difference a b = .ok (out, behind)) :
    (behind = false → value out.val + value b.val = value a.val) ∧
    (behind = true → value a.val < value b.val) := by
  unfold fraction.difference at h
  obtain ⟨n, hn, h⟩ := bind_ok h
  have ln := longer_ok hn
  have inv := difference_loop_ok (by simp) (by scalar_tac) (by simp [value]) h
  have ol : out.val.length = n.val := inv.1
  have small := value_lt out.val
  rw [ol] at small
  have e := inv.2
  rw [value_take_all _ _ ln.1, value_take_all _ _ ln.2] at e
  constructor
  · rintro rfl
    simpa using e
  · rintro rfl
    simp only [Bool.toNat_true, one_mul] at e
    omega

/-- A growable array seen as a slice has the same digits. -/
theorem deref_val (v : alloc.vec.Vec U32) : (alloc.vec.Vec.deref v).val = v.val := by
  simp [alloc.vec.Vec.deref, alloc.vec.Vec.val]

theorem place_lt (l : List U32) (i : Nat) (h : i < l.length) : place l i = l[i].val := by
  simp [place, h]

theorem place_le (l : List U32) (i : Nat) : place l i * 4294967296 ^ i ≤ value l := by
  induction l generalizing i with
  | nil => simp [place, value]
  | cons x xs ih =>
    cases i with
    | zero => simp [place, value]
    | succ k =>
      have e : place (x :: xs) (k + 1) = place xs k := by simp [place]
      have := ih k
      rw [e, value, pow_succ]
      nlinarith

theorem zeros_loop_ok {shift : Usize} {out : alloc.vec.Vec U32} {k : Usize} {out' : alloc.vec.Vec U32}
    (hlen : out.length = k.val) (hk : k.val ≤ shift.val) (hv : value out.val = 0)
    (h : fraction.scaled_loop0 shift out k = .ok out') :
    out'.length = shift.val ∧ value out'.val = 0 := by
  unfold fraction.scaled_loop0 at h
  refine loop_ok (α := alloc.vec.Vec U32 × Usize) (β := alloc.vec.Vec U32)
    (fun s => shift.val - s.2.val)
    (fun s => s.1.length = s.2.val ∧ s.2.val ≤ shift.val ∧ value s.1.val = 0)
    (fun r => r.length = shift.val ∧ value r.val = 0)
    _ ?_ (out, k) ⟨hlen, hk, hv⟩ out' h
  rintro ⟨out, k⟩ ⟨hlen, hk, hv⟩ r h
  simp only at hlen hk hv h
  unfold fraction.scaled_loop0.body at h
  split at h
  · rename_i lt
    obtain ⟨out1, ho, h⟩ := bind_ok h
    have eo := push_ok ho
    obtain ⟨k', hk1, h⟩ := bind_ok h
    have ek := ok_of_spec (Usize.add_spec (by scalar_tac)) hk1
    rw [Result.ok.injEq] at h
    subst h
    have kv : k'.val = k.val + 1 := by scalar_tac
    have klt : k.val < shift.val := by scalar_tac
    have hl : out.val.length = k.val := hlen
    simp only
    refine ⟨⟨?_, ?_, ?_⟩, ?_⟩
    · simp [eo, hl, kv]
    · omega
    · rw [eo, value_append, hv]
      simp
    · omega
  · rename_i ge
    rw [Result.ok.injEq] at h
    subst h
    have e : k.val = shift.val := by scalar_tac
    simp only
    rw [← e]
    exact ⟨hlen, hv⟩

theorem scaled_loop_ok {a : Slice U32} {d : U32} (s : Nat) {out : alloc.vec.Vec U32} {carry : U32} {i : Usize}
    {out' : alloc.vec.Vec U32} {carry' : U32}
    (hlen : out.length = s + i.val) (hi : i.val ≤ a.length)
    (hv : value out.val + carry.val * 4294967296 ^ (s + i.val) =
      value (a.val.take i.val) * d.val * 4294967296 ^ s)
    (h : fraction.scaled_loop1 a d out carry i = .ok (out', carry')) :
    out'.length = s + a.length ∧ value out'.val + carry'.val * 4294967296 ^ (s + a.length) =
      value a.val * d.val * 4294967296 ^ s := by
  unfold fraction.scaled_loop1 at h
  refine loop_ok (α := alloc.vec.Vec U32 × U32 × Usize) (β := alloc.vec.Vec U32 × U32)
    (fun x => a.length - x.2.2.val)
    (fun x => x.1.length = s + x.2.2.val ∧ x.2.2.val ≤ a.length ∧
      value x.1.val + x.2.1.val * 4294967296 ^ (s + x.2.2.val) =
        value (a.val.take x.2.2.val) * d.val * 4294967296 ^ s)
    (fun r => r.1.length = s + a.length ∧ value r.1.val + r.2.val * 4294967296 ^ (s + a.length) =
      value a.val * d.val * 4294967296 ^ s)
    _ ?_ (out, carry, i) ⟨hlen, hi, hv⟩ (out', carry') h
  rintro ⟨out, carry, i⟩ ⟨hlen, hi, hv⟩ r h
  simp only at hlen hi hv h
  unfold fraction.scaled_loop1.body at h
  simp only at h
  split at h
  · rename_i lt
    have ilt : i.val < a.length := by scalar_tac
    obtain ⟨x, hx, h⟩ := bind_ok h
    have ex := ok_of_spec (Slice.index_usize_spec a i ilt) hx
    have px : x.val = place a.val i.val := by rw [place_lt _ _ ilt, ex]
    obtain ⟨c1, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨c2, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    have bx : x.val ≤ 4294967295 := by scalar_tac
    have bd : d.val ≤ 4294967295 := by scalar_tac
    have bm : x.val * d.val ≤ 4294967295 * 4294967295 := Nat.mul_le_mul bx bd
    obtain ⟨m, hm, h⟩ := bind_ok h
    have em := ok_of_spec (U64.mul_spec (by scalar_tac)) hm
    obtain ⟨c3, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    have mv : m.val = x.val * d.val := by scalar_tac
    obtain ⟨t, ht, h⟩ := bind_ok h
    have et := ok_of_spec (U64.add_spec (by scalar_tac)) ht
    obtain ⟨lo, hlo, h⟩ := bind_ok h
    have elo := ok_of_spec (U64.rem_spec t (by decide)) hlo
    obtain ⟨lo32, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨out1, ho, h⟩ := bind_ok h
    have eo := push_ok ho
    obtain ⟨hi', hhi, h⟩ := bind_ok h
    have ehi := ok_of_spec (U64.div_spec t (by decide)) hhi
    obtain ⟨hi32, hc, h⟩ := bind_ok h
    obtain rfl := lift_ok hc
    obtain ⟨i', hi1, h⟩ := bind_ok h
    have ei := ok_of_spec (Usize.add_spec (by scalar_tac)) hi1
    rw [Result.ok.injEq] at h
    subst h
    have tv : t.val = x.val * d.val + carry.val := by scalar_tac
    have lov : (UScalar.cast UScalarTy.U32 lo).val = t.val % 4294967296 := by
      rw [UScalar.cast_val_eq]
      scalar_tac
    have hiv : (UScalar.cast UScalarTy.U32 hi').val = t.val / 4294967296 := by
      rw [UScalar.cast_val_eq]
      scalar_tac
    have iv : i'.val = i.val + 1 := by scalar_tac
    have hl : out.val.length = s + i.val := hlen
    simp only
    refine ⟨⟨?_, ?_, ?_⟩, ?_⟩
    · simp [eo, hl, iv]
      omega
    · omega
    · rw [eo, value_append, hl, lov, hiv, iv, value_take_succ, ← px, ← add_assoc, pow_succ]
      have key := split_digit t.val (4294967296 ^ (s + i.val))
      rw [tv] at key ⊢
      rw [pow_add] at key hv ⊢
      linarith [key, hv]
    · omega
  · rename_i ge
    rw [Result.ok.injEq] at h
    subst h
    have e : i.val = a.length := by scalar_tac
    simp only
    have full : List.take i.val a.val = a.val := List.take_of_length_le (by scalar_tac)
    rw [full] at hv
    rw [← e]
    exact ⟨hlen, hv⟩

/-- Whatever the Rust scaling returns means the number times the digit, moved up by the shift. -/
theorem scaled_ok {a : Slice U32} {d : U32} {shift : Usize} {out : alloc.vec.Vec U32}
    (h : fraction.scaled a d shift = .ok out) :
    value out.val = value a.val * d.val * 4294967296 ^ shift.val := by
  unfold fraction.scaled at h
  obtain ⟨z, hz, h⟩ := bind_ok h
  have zs := zeros_loop_ok (by simp) (by scalar_tac) (by simp [value]) hz
  obtain ⟨⟨o, c⟩, hl, h⟩ := bind_ok h
  have inv := scaled_loop_ok shift.val (by simpa using zs.1) (by scalar_tac)
    (by simp [value, zs.2]) hl
  have ol : o.val.length = shift.val + a.length := inv.1
  rw [push_ok h, value_append, ol, inv.2]

theorem product_loop_ok {a b : Slice U32} {total : alloc.vec.Vec U32} {j : Usize} {out : alloc.vec.Vec U32}
    (hj : j.val ≤ b.length) (hv : value total.val = value a.val * value (b.val.take j.val))
    (h : fraction.product_loop a b total j = .ok out) :
    value out.val = value a.val * value b.val := by
  unfold fraction.product_loop at h
  refine loop_ok (α := alloc.vec.Vec U32 × Usize) (β := alloc.vec.Vec U32)
    (fun x => b.length - x.2.val)
    (fun x => x.2.val ≤ b.length ∧ value x.1.val = value a.val * value (b.val.take x.2.val))
    (fun r => value r.val = value a.val * value b.val)
    _ ?_ (total, j) ⟨hj, hv⟩ out h
  rintro ⟨total, j⟩ ⟨hj, hv⟩ r h
  simp only at hj hv h
  unfold fraction.product_loop.body at h
  simp only at h
  split at h
  · rename_i lt
    have jlt : j.val < b.length := by scalar_tac
    obtain ⟨x, hx, h⟩ := bind_ok h
    have ex := ok_of_spec (Slice.index_usize_spec b j jlt) hx
    have px : x.val = place b.val j.val := by rw [place_lt _ _ jlt, ex]
    obtain ⟨part, hp, h⟩ := bind_ok h
    have ep := scaled_ok hp
    obtain ⟨total1, hs, h⟩ := bind_ok h
    have es := sum_ok hs
    obtain ⟨j', hj1, h⟩ := bind_ok h
    have ej := ok_of_spec (Usize.add_spec (by scalar_tac)) hj1
    rw [Result.ok.injEq] at h
    subst h
    have jv : j'.val = j.val + 1 := by scalar_tac
    simp only
    refine ⟨⟨?_, ?_⟩, ?_⟩
    · omega
    · have es' : value total1.val = value total.val + value part.val := by
        simpa only [deref_val] using es
      rw [es', hv, ep, jv, value_take_succ, ← px]
      ring
    · omega
  · rename_i ge
    rw [Result.ok.injEq] at h
    subst h
    have full : List.take j.val b.val = b.val := List.take_of_length_le (by scalar_tac)
    rw [full] at hv
    exact hv

/-- Whatever the Rust multiplication returns means the product. -/
theorem product_ok {a b : Slice U32} {out : alloc.vec.Vec U32} (h : fraction.product a b = .ok out) :
    value out.val = value a.val * value b.val :=
  product_loop_ok (by scalar_tac) (by simp [value]) h

theorem is_zero_loop_ok {a : Slice U32} {i : Usize} {r : Bool}
    (hi : i.val ≤ a.length) (hv : value (a.val.take i.val) = 0)
    (h : fraction.is_zero_loop a i = .ok r) : (r = true ↔ value a.val = 0) := by
  unfold fraction.is_zero_loop at h
  refine loop_ok (α := Usize) (β := Bool)
    (fun x => a.length - x.val)
    (fun x => x.val ≤ a.length ∧ value (a.val.take x.val) = 0)
    (fun r => (r = true ↔ value a.val = 0))
    _ ?_ i ⟨hi, hv⟩ r h
  rintro i ⟨hi, hv⟩ r h
  unfold fraction.is_zero_loop.body at h
  simp only at h
  split at h
  · rename_i lt
    have ilt : i.val < a.length := by scalar_tac
    obtain ⟨x, hx, h⟩ := bind_ok h
    have ex := ok_of_spec (Slice.index_usize_spec a i ilt) hx
    have px : x.val = place a.val i.val := by rw [place_lt _ _ ilt, ex]
    split at h
    · rename_i nz
      rw [Result.ok.injEq] at h
      subst h
      have xnz : x.val ≠ 0 := by scalar_tac
      have le := place_le a.val i.val
      rw [← px] at le
      have pos : 0 < x.val * 4294967296 ^ i.val := Nat.mul_pos (Nat.pos_of_ne_zero xnz) (by positivity)
      simp only
      constructor
      · intro f
        cases f
      · intro z
        omega
    · rename_i z
      obtain ⟨i', hi1, h⟩ := bind_ok h
      have ei := ok_of_spec (Usize.add_spec (by scalar_tac)) hi1
      rw [Result.ok.injEq] at h
      subst h
      have iv : i'.val = i.val + 1 := by scalar_tac
      have xz : x.val = 0 := by scalar_tac
      simp only
      refine ⟨⟨by omega, ?_⟩, by omega⟩
      rw [iv, value_take_succ, hv, ← px, xz]
      simp
  · rename_i ge
    rw [Result.ok.injEq] at h
    subst h
    have full : List.take i.val a.val = a.val := List.take_of_length_le (by scalar_tac)
    rw [full] at hv
    simpa using hv

/-- Whatever the Rust zero test returns is right: true exactly when the digits mean zero. -/
theorem is_zero_ok {a : Slice U32} {r : Bool} (h : fraction.is_zero a = .ok r) :
    (r = true ↔ value a.val = 0) :=
  is_zero_loop_ok (by scalar_tac) (by simp [value]) h

/-- Whatever the Rust reading of a 128-bit whole number returns means that number. -/
theorem whole_ok {n : U128} {out : alloc.vec.Vec U32} (h : fraction.whole n = .ok out) :
    value out.val = n.val := by
  unfold fraction.whole at h
  obtain ⟨r0, h0, h⟩ := bind_ok h
  have e0 := ok_of_spec (U128.rem_spec n (by decide)) h0
  obtain ⟨c0, hc, h⟩ := bind_ok h
  obtain rfl := lift_ok hc
  obtain ⟨o0, ho0, h⟩ := bind_ok h
  have eo0 := push_ok ho0
  obtain ⟨q1, hq1, h⟩ := bind_ok h
  have eq1 := ok_of_spec (U128.div_spec n (by decide)) hq1
  obtain ⟨r1, h1, h⟩ := bind_ok h
  have e1 := ok_of_spec (U128.rem_spec q1 (by decide)) h1
  obtain ⟨c1, hc, h⟩ := bind_ok h
  obtain rfl := lift_ok hc
  obtain ⟨o1, ho1, h⟩ := bind_ok h
  have eo1 := push_ok ho1
  obtain ⟨q2, hq2, h⟩ := bind_ok h
  have eq2 := ok_of_spec (U128.div_spec q1 (by decide)) hq2
  obtain ⟨r2, h2, h⟩ := bind_ok h
  have e2 := ok_of_spec (U128.rem_spec q2 (by decide)) h2
  obtain ⟨c2, hc, h⟩ := bind_ok h
  obtain rfl := lift_ok hc
  obtain ⟨o2, ho2, h⟩ := bind_ok h
  have eo2 := push_ok ho2
  obtain ⟨q2', hq2', h⟩ := bind_ok h
  have eq2' := ok_of_spec (U128.div_spec q1 (by decide)) hq2'
  obtain ⟨q3, hq3, h⟩ := bind_ok h
  have eq3 := ok_of_spec (U128.div_spec q2' (by decide)) hq3
  obtain ⟨c3, hc, h⟩ := bind_ok h
  obtain rfl := lift_ok hc
  have eo3 := push_ok h
  have v0 : (UScalar.cast UScalarTy.U32 r0).val = n.val % 4294967296 := by
    rw [UScalar.cast_val_eq]
    scalar_tac
  have v1 : (UScalar.cast UScalarTy.U32 r1).val = n.val / 4294967296 % 4294967296 := by
    rw [UScalar.cast_val_eq]
    scalar_tac
  have v2 : (UScalar.cast UScalarTy.U32 r2).val = n.val / 4294967296 / 4294967296 % 4294967296 := by
    rw [UScalar.cast_val_eq]
    scalar_tac
  have v3 : (UScalar.cast UScalarTy.U32 q3).val = n.val / 4294967296 / 4294967296 / 4294967296 := by
    rw [UScalar.cast_val_eq]
    scalar_tac
  have empty : (alloc.vec.Vec.new U32).val = [] := by simp
  rw [eo3, value_append, eo2, value_append, eo1, value_append, eo0, value_append, empty]
  simp only [value, List.nil_append, List.length_append, List.length_cons, List.length_nil, v0, v1, v2, v3]
  norm_num
  omega

/-- A whole number with a sign, as an integer. -/
def signed (negative : Bool) (n : Nat) : Int := if negative then -(n : Int) else n

/-- Whatever the Rust signed sum returns means the sum of the two signed numbers. -/
theorem signed_sum_ok {an bn rn : Bool} {a b : Slice U32} {r : alloc.vec.Vec U32}
    (h : fraction.signed_sum an a bn b = .ok (rn, r)) :
    signed rn (value r.val) = signed an (value a.val) + signed bn (value b.val) := by
  unfold fraction.signed_sum at h
  split at h
  · rename_i same
    obtain ⟨v, hv, h⟩ := bind_ok h
    have ev := sum_ok hv
    rw [Result.ok.injEq, Prod.mk.injEq] at h
    obtain ⟨rfl, rfl⟩ := h
    subst same
    cases an <;> simp [signed, ev]
    omega
  · rename_i differ
    obtain ⟨⟨ahead, behind⟩, hd, h⟩ := bind_ok h
    have ed := difference_ok hd
    cases behind with
    | true =>
      obtain ⟨⟨other, flag⟩, hd2, h⟩ := bind_ok h
      have ed2 := difference_ok hd2
      replace h : (ok (bn, other) : Result (Bool × alloc.vec.Vec U32)) = ok (rn, r) := h
      rw [Result.ok.injEq, Prod.mk.injEq] at h
      obtain ⟨rfl, rfl⟩ := h
      have lt := ed.2 rfl
      have eo : value other.val + value a.val = value b.val := by
        cases flag with
        | false => exact ed2.1 rfl
        | true => have := ed2.2 rfl; omega
      cases an <;> cases bn <;> simp_all [signed] <;> omega
    | false =>
      replace h : (ok (an, ahead) : Result (Bool × alloc.vec.Vec U32)) = ok (rn, r) := h
      rw [Result.ok.injEq, Prod.mk.injEq] at h
      obtain ⟨rfl, rfl⟩ := h
      have eo := ed.1 rfl
      cases an <;> cases bn <;> simp_all [signed] <;> omega

#print axioms sum_ok
#print axioms difference_ok
#print axioms product_ok
#print axioms is_zero_ok
#print axioms whole_ok
#print axioms signed_sum_ok
end TeacherKit.Digits
