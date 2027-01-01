;; wave.wat — Daredevil's "radar sense", as physics.
;; Solves the 2-D wave equation  u_tt = c^2 (u_xx + u_yy)  on a grid with an explicit
;; finite-difference (FDTD) scheme, four cells at a time with SIMD.
;;
;;   step(p, c, d, w, h, k)
;;       p = previous field, updated IN PLACE into the next one
;;       c = current field        d = per-cell damping (0 inside walls, <1 near the edge)
;;       k = (c*dt/dx)^2 <= 0.5   (2-D stability limit)
;;       next = d * ( 2c - p + k * (left + right + up + down - 4c) ), clamped to +-3
;;       Requires w = 4m + 2 so that the interior 1..w-2 is a whole number of vectors.
;;
;;   render(c, glow, edge, out, n, w, decay, gain, light)
;;       turns the field into RGBA pixels. glow remembers where waves have been
;;       (the "afterimage"); walls (edge > 0) light up when waves pass beside them.
;;       light = 0: red light on black (additive)   light = 1: red ink on paper (multiply)
(module
  (import "env" "mem" (memory 1))

  (func (export "step") (param $p i32) (param $c i32) (param $d i32) (param $w i32) (param $h i32) (param $k f32)
    (local $y i32) (local $x i32) (local $i i32) (local $w4 i32) (local $a i32)
    (local $cv v128) (local $lap v128) (local $kv v128) (local $hi v128) (local $lo v128) (local $four v128)
    (local.set $w4   (i32.shl (local.get $w) (i32.const 2)))
    (local.set $kv   (f32x4.splat (local.get $k)))
    (local.set $hi   (f32x4.splat (f32.const 3)))
    (local.set $lo   (f32x4.splat (f32.const -3)))
    (local.set $four (f32x4.splat (f32.const 4)))
    (local.set $y (i32.const 1))
    (loop $ly
      (local.set $x (i32.const 1))
      (local.set $i (i32.shl (i32.add (i32.mul (local.get $y) (local.get $w)) (i32.const 1)) (i32.const 2)))
      (loop $lx
        (local.set $a  (i32.add (local.get $c) (local.get $i)))
        (local.set $cv (v128.load (local.get $a)))
        (local.set $lap
          (f32x4.sub
            (f32x4.add
              (f32x4.add (v128.load (i32.sub (local.get $a) (i32.const 4)))
                         (v128.load (i32.add (local.get $a) (i32.const 4))))
              (f32x4.add (v128.load (i32.sub (local.get $a) (local.get $w4)))
                         (v128.load (i32.add (local.get $a) (local.get $w4)))))
            (f32x4.mul (local.get $cv) (local.get $four))))
        (v128.store (i32.add (local.get $p) (local.get $i))
          (f32x4.pmax (local.get $lo)
            (f32x4.pmin (local.get $hi)
              (f32x4.mul
                (f32x4.add
                  (f32x4.sub (f32x4.add (local.get $cv) (local.get $cv)) (v128.load (i32.add (local.get $p) (local.get $i))))
                  (f32x4.mul (local.get $kv) (local.get $lap)))
                (v128.load (i32.add (local.get $d) (local.get $i)))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (local.set $x (i32.add (local.get $x) (i32.const 4)))
        (br_if $lx (i32.lt_u (local.get $x) (i32.sub (local.get $w) (i32.const 1)))))
      (local.set $y (i32.add (local.get $y) (i32.const 1)))
      (br_if $ly (i32.lt_u (local.get $y) (i32.sub (local.get $h) (i32.const 1))))))

  (func $clamp01 (param $v f32) (result f32)
    (if (result f32) (f32.ne (local.get $v) (local.get $v))      ;; NaN -> 0, so i32.trunc can never trap
      (then (f32.const 0))
      (else (f32.max (f32.const 0) (f32.min (f32.const 1) (local.get $v))))))

  (func (export "render") (param $c i32) (param $g i32) (param $e i32) (param $o i32) (param $n i32) (param $w i32)
                           (param $decay f32) (param $gain f32) (param $light i32)
    (local $i i32) (local $a i32) (local $w4 i32) (local $gl f32) (local $v f32) (local $m f32)
    (local $r i32) (local $gr i32) (local $b i32)
    (local.set $w4 (i32.shl (local.get $w) (i32.const 2)))
    (local.set $i (i32.add (local.get $w) (i32.const 1)))
    (loop $l
      (local.set $a (i32.shl (local.get $i) (i32.const 2)))
      (local.set $gl
        (f32.max (f32.mul (f32.load (i32.add (local.get $g) (local.get $a))) (local.get $decay))
                 (f32.abs (f32.load (i32.add (local.get $c) (local.get $a))))))
      (f32.store (i32.add (local.get $g) (local.get $a)) (local.get $gl))
      (local.set $v (local.get $gl))
      (if (f32.gt (f32.load (i32.add (local.get $e) (local.get $a))) (f32.const 0))
        (then
          (local.set $m
            (f32.max
              (f32.max (f32.load (i32.add (i32.add (local.get $g) (local.get $a)) (i32.const 4)))
                       (f32.load (i32.sub (i32.add (local.get $g) (local.get $a)) (i32.const 4))))
              (f32.max (f32.load (i32.add (i32.add (local.get $g) (local.get $a)) (local.get $w4)))
                       (f32.load (i32.sub (i32.add (local.get $g) (local.get $a)) (local.get $w4))))))
          (local.set $v (f32.max (local.get $v) (f32.mul (local.get $m) (f32.const 1.9))))))
      (local.set $v (call $clamp01 (f32.mul (local.get $v) (local.get $gain))))
      (if (i32.eqz (local.get $light))
        (then
          (local.set $r  (i32.trunc_f32_s (f32.mul (f32.const 255) (call $clamp01 (f32.mul (local.get $v) (f32.const 2.1))))))
          (local.set $gr (i32.trunc_f32_s (f32.mul (f32.const 150) (call $clamp01 (f32.sub (f32.mul (local.get $v) (f32.const 1.7)) (f32.const 0.5))))))
          (local.set $b  (i32.trunc_f32_s (f32.mul (f32.const 110) (call $clamp01 (f32.sub (f32.mul (local.get $v) (f32.const 1.6)) (f32.const 1.0)))))))
        (else
          (local.set $r  (i32.trunc_f32_s (f32.sub (f32.const 255) (f32.mul (f32.const 70)  (local.get $v)))))
          (local.set $gr (i32.trunc_f32_s (f32.sub (f32.const 255) (f32.mul (f32.const 215) (local.get $v)))))
          (local.set $b  (i32.trunc_f32_s (f32.sub (f32.const 255) (f32.mul (f32.const 235) (local.get $v)))))))
      (i32.store (i32.add (local.get $o) (local.get $a))
        (i32.or (i32.or (i32.const 0xFF000000) (i32.shl (local.get $b) (i32.const 16)))
                (i32.or (i32.shl (local.get $gr) (i32.const 8)) (local.get $r))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $l (i32.lt_u (local.get $i) (i32.sub (local.get $n) (i32.add (local.get $w) (i32.const 1)))))))
)
