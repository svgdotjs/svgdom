import { Box, NoBox } from '../other/Box.js'
import { Point } from '../other/Point.js'
// TODO: use own matrix implementation
import { matrixFactory } from './../dom/svg/SVGMatrix.js'
import { PointCloud } from './PointCloud.js'

const segmentParameters = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  C: 6,
  S: 4,
  Q: 4,
  T: 2,
  A: 7,
  Z: 0
}

const pathHandlers = {
  M(c, p, r, p0) {
    p.x = p0.x = c[0]
    p.y = p0.y = c[1]

    return new Move(p)
  },
  L(c, p) {
    const ret = new Line(p.x, p.y, c[0], c[1]) // .offset(o)
    p.x = c[0]
    p.y = c[1]
    return ret
  },
  H(c, p) {
    return pathHandlers.L([c[0], p.y], p)
  },
  V(c, p) {
    return pathHandlers.L([p.x, c[0]], p)
  },
  Q(c, p, r) {
    const ret = Cubic.fromQuad(p, new Point(c[0], c[1]), new Point(c[2], c[3])) // .offset(o)
    p.x = c[2]
    p.y = c[3]

    const reflect = new Point(c[0], c[1]).reflectAt(p)
    r.x = reflect.x
    r.y = reflect.y

    return ret
  },
  T(c, p, r, p0, previous) {
    // reflection makes only sense if this command was preceeded by another quadratic command (QT)
    if ('QT'.includes(previous)) {
      c = [r.x, r.y].concat(c)
    } else {
      c = [p.x, p.y].concat(c)
    }
    return pathHandlers.Q(c, p, r)
  },
  C(c, p, r) {
    const ret = new Cubic(
      p,
      new Point(c[0], c[1]),
      new Point(c[2], c[3]),
      new Point(c[4], c[5])
    ) // .offset(o)
    p.x = c[4]
    p.y = c[5]
    const reflect = new Point(c[2], c[3]).reflectAt(p)
    r.x = reflect.x
    r.y = reflect.y
    return ret
  },
  S(c, p, r, p0, previous) {
    // reflection makes only sense if this command was preceeded by another cubic command (CS)
    if ('CS'.includes(previous)) {
      c = [r.x, r.y].concat(c)
    } else {
      c = [p.x, p.y].concat(c)
    }
    return pathHandlers.C(c, p, r)
  },
  Z(c, p, r, p0) {
    // FIXME: The behavior of Z depends on the command before
    return pathHandlers.L([p0.x, p0.y], p)
  },
  A(c, p, _r) {
    const ret = new Arc(p, new Point(c[5], c[6]), c[0], c[1], c[2], c[3], c[4])
    p.x = c[5]
    p.y = c[6]
    return ret
  }
}

const mlhvqtcsa = 'mlhvqtcsaz'.split('')

for (let i = 0, il = mlhvqtcsa.length; i < il; ++i) {
  pathHandlers[mlhvqtcsa[i]] = (function (i) {
    return function (c, p, r, p0, previous) {
      if (i === 'H') c[0] = c[0] + p.x
      else if (i === 'V') c[0] = c[0] + p.y
      else if (i === 'A') {
        c[5] = c[5] + p.x
        c[6] = c[6] + p.y
      } else {
        for (let j = 0, jl = c.length; j < jl; ++j) {
          c[j] = c[j] + (j % 2 ? p.y : p.x)
        }
      }

      return pathHandlers[i](c, p, r, p0, previous)
    }
  })(mlhvqtcsa[i].toUpperCase())
}

// Adapted from svg.js src/utils/pathParser.js (MIT, Copyright (c) 2012-2018 Wout Fierens).
// Scan one number at a time so that only arc flags need special handling.
function numberEnd(d, index) {
  if (d[index] === '+' || d[index] === '-') ++index
  let pointSeen = false
  let hasExponent = false

  while (index < d.length) {
    const code = d.charCodeAt(index)
    if (code >= 48 && code <= 57) {
      ++index
    } else if (code === 46 && !pointSeen && !hasExponent) {
      // A second decimal point or one after an exponent starts the next number.
      pointSeen = true
      ++index
    } else if (code === 69 || code === 101) {
      // A sign immediately after E or e belongs to the exponent.
      hasExponent = true
      ++index
      if (d[index] === '+' || d[index] === '-') ++index
    } else {
      break
    }
  }
  return index
}

function isDelimiter(token) {
  return (
    token === ' ' ||
    token === ',' ||
    token === '\t' ||
    token === '\n' ||
    token === '\r' ||
    token === '\f'
  )
}

export function pathParser(d) {
  if (!d) return []

  const segments = []
  const p = new Point()
  const p0 = new Point()
  const r = new Point()
  let index = 0
  let command
  let previous

  while (index < d.length) {
    const token = d[index]
    if (isDelimiter(token)) {
      ++index
      continue
    }

    if (Object.hasOwn(pathHandlers, token)) {
      command = token
      ++index
    } else if (!command || previous === 'Z') {
      break
    } else if (command === 'M') {
      // Additional coordinate pairs after a moveto are implicit lineto commands
      command = 'L'
    } else if (command === 'm') {
      command = 'l'
    }

    const type = command.toUpperCase()
    const count = segmentParameters[type]
    const params = []
    for (let i = 0; i < count; ++i) {
      while (isDelimiter(d[index])) ++index

      // In 0110 the flags are 0 and 1, then x is 10.
      if (type === 'A' && (i === 3 || i === 4)) {
        const flag = d[index++]
        if (flag !== '0' && flag !== '1') return segments
        params.push(flag === '1' ? 1 : 0)
        continue
      }

      // Keep completed segments if this one is incomplete or invalid.
      const start = index
      index = numberEnd(d, index)
      if (index === start) return segments
      const value = Number(d.slice(start, index))
      if (!Number.isFinite(value)) return segments
      params.push(value)
    }

    segments.push(pathHandlers[command](params, p, r, p0, previous))
    previous = type
  }
  return segments
}

class Move {
  constructor(p) {
    this.p1 = p.clone()
  }

  // FIXME: Use pointcloud
  bbox() {
    const p = this.p1
    return new Box(p.x, p.y, 0, 0)
  }

  getCloud() {
    return new PointCloud([this.p1])
  }

  length() {
    return 0
  }

  toPath() {
    return ['M', this.p1.x, this.p1.y].join(' ')
  }

  toPathFragment() {
    return ['M', this.p1.x, this.p1.y]
  }

  transform(matrix) {
    this.p1.transformO(matrix)
    return this
  }
}

export class Arc {
  constructor(p1, p2, rx, ry, φ, arc, sweep) {
    // https://www.w3.org/TR/SVG/implnote.html#ArcCorrectionOutOfRangeRadii
    if (!rx || !ry) return new Line(p1, p2)

    rx = Math.abs(rx)
    ry = Math.abs(ry)

    this.p1 = p1.clone()
    this.p2 = p2.clone()
    this.arc = arc ? 1 : 0
    this.sweep = sweep ? 1 : 0

    // Calculate cos and sin of angle phi
    const cosφ = Math.cos((φ / 180) * Math.PI)
    const sinφ = Math.sin((φ / 180) * Math.PI)

    // https://www.w3.org/TR/SVG/implnote.html#ArcConversionEndpointToCenter
    // (eq. 5.1)
    const p1_ = new Point((p1.x - p2.x) / 2, (p1.y - p2.y) / 2).transform(
      matrixFactory(cosφ, -sinφ, sinφ, cosφ, 0, 0)
    )

    // (eq. 6.2)
    // Make sure the radius fit with the arc and correct if neccessary
    const ratio = p1_.x ** 2 / rx ** 2 + p1_.y ** 2 / ry ** 2

    // (eq. 6.3)
    if (ratio > 1) {
      rx = Math.sqrt(ratio) * rx
      ry = Math.sqrt(ratio) * ry
    }

    // (eq. 5.2)
    const rxQuad = rx ** 2
    const ryQuad = ry ** 2

    const divisor1 = rxQuad * p1_.y ** 2
    const divisor2 = ryQuad * p1_.x ** 2
    const dividend = rxQuad * ryQuad - divisor1 - divisor2
    const centerTolerance =
      Number.EPSILON * 8 * Math.max(rxQuad * ryQuad, divisor1 + divisor2, 1)

    let c_
    if (dividend <= centerTolerance) {
      c_ = new Point(0, 0)
    } else {
      c_ = new Point((rx * p1_.y) / ry, (-ry * p1_.x) / rx).mul(
        Math.sqrt(dividend / (divisor1 + divisor2))
      )
    }

    if (this.arc === this.sweep) c_ = c_.mul(-1)

    // (eq. 5.3)
    const c = c_
      .transform(matrixFactory(cosφ, sinφ, -sinφ, cosφ, 0, 0))
      .add(new Point((p1.x + p2.x) / 2, (p1.y + p2.y) / 2))

    const anglePoint = new Point((p1_.x - c_.x) / rx, (p1_.y - c_.y) / ry)

    /* For eq. 5.4 see angleTo function */

    // (eq. 5.5)
    const θ = new Point(1, 0).angleTo(anglePoint)

    // (eq. 5.6)
    let Δθ = anglePoint.angleTo(
      new Point((-p1_.x - c_.x) / rx, (-p1_.y - c_.y) / ry)
    )

    Δθ = Δθ % (2 * Math.PI)

    if (!sweep && Δθ > 0) Δθ -= 2 * Math.PI
    if (sweep && Δθ < 0) Δθ += 2 * Math.PI

    this.c = c
    this.theta = (θ * 180) / Math.PI
    this.theta2 = ((θ + Δθ) * 180) / Math.PI

    this.delta = (Δθ * 180) / Math.PI
    this.rx = rx
    this.ry = ry
    this.phi = φ
    this.cosφ = cosφ
    this.sinφ = sinφ
  }

  static fromCenterForm(c, rx, ry, φ, θ, Δθ) {
    const cosφ = Math.cos((φ / 180) * Math.PI)
    const sinφ = Math.sin((φ / 180) * Math.PI)
    const m = matrixFactory(cosφ, sinφ, -sinφ, cosφ, 0, 0)

    const p1 = new Point(
      rx * Math.cos((θ / 180) * Math.PI),
      ry * Math.sin((θ / 180) * Math.PI)
    )
      .transform(m)
      .add(c)

    const p2 = new Point(
      rx * Math.cos(((θ + Δθ) / 180) * Math.PI),
      ry * Math.sin(((θ + Δθ) / 180) * Math.PI)
    )
      .transform(m)
      .add(c)

    const arc = Math.abs(Δθ) > 180 ? 1 : 0
    const sweep = Δθ > 0 ? 1 : 0

    return new Arc(p1, p2, rx, ry, φ, arc, sweep)
  }

  bbox() {
    const cloud = this.getCloud()
    return cloud.bbox()
  }

  clone() {
    return new Arc(
      this.p1,
      this.p2,
      this.rx,
      this.ry,
      this.phi,
      this.arc,
      this.sweep
    )
  }

  getCloud() {
    if (this.p1.equals(this.p2)) return new PointCloud([this.p1])

    // x and y have their extrema where their derivative by the angle is zero
    const θx = Math.atan2(-this.ry * this.sinφ, this.rx * this.cosφ)
    const θy = Math.atan2(this.ry * this.cosφ, this.rx * this.sinφ)

    return new PointCloud([
      this.p1,
      this.p2,
      ...this.pointsAtAngle(θx),
      ...this.pointsAtAngle(θy)
    ])
  }

  length() {
    return this.lengthAt()
  }

  lengthAt(t = 1) {
    if (this.p1.equals(this.p2)) return 0

    const start = (this.theta / 180) * Math.PI
    const end = ((this.theta + t * this.delta) / 180) * Math.PI
    const speed = angle => this.speedAt(angle)

    const simpson = (a, b, fa, fm, fb) => ((b - a) / 6) * (fa + 4 * fm + fb)
    const integrate = (a, b, fa, fm, fb, estimate, tolerance, depth) => {
      const middle = (a + b) / 2
      const leftMiddle = (a + middle) / 2
      const rightMiddle = (middle + b) / 2
      const leftValue = speed(leftMiddle)
      const rightValue = speed(rightMiddle)
      const left = simpson(a, middle, fa, leftValue, fm)
      const right = simpson(middle, b, fm, rightValue, fb)
      const error = left + right - estimate

      if (depth === 0 || Math.abs(error) <= 15 * tolerance) {
        return left + right + error / 15
      }

      return (
        integrate(
          a,
          middle,
          fa,
          leftValue,
          fm,
          left,
          tolerance / 2,
          depth - 1
        ) +
        integrate(
          middle,
          b,
          fm,
          rightValue,
          fb,
          right,
          tolerance / 2,
          depth - 1
        )
      )
    }

    const middle = (start + end) / 2
    const startValue = speed(start)
    const middleValue = speed(middle)
    const endValue = speed(end)
    const estimate = simpson(start, end, startValue, middleValue, endValue)

    return Math.abs(
      integrate(
        start,
        end,
        startValue,
        middleValue,
        endValue,
        estimate,
        1e-9 * Math.max(1, Math.abs(estimate)),
        20
      )
    )
  }

  pointAt(t) {
    if (this.p1.equals(this.p2)) return this.p1.clone()

    const tInAngle = ((this.theta + t * this.delta) / 180) * Math.PI
    const sinθ = Math.sin(tInAngle)
    const cosθ = Math.cos(tInAngle)

    return new Point(
      this.cosφ * this.rx * cosθ - this.sinφ * this.ry * sinθ + this.c.x,
      this.sinφ * this.rx * cosθ + this.cosφ * this.ry * sinθ + this.c.y
    )
  }

  pointAtLength(len) {
    const length = this.length()
    let min = 0
    let max = 1
    // Exact for circles. For ellipses, improve t until the length up to it fits
    let t = len / length

    for (let i = 0; i < 50; ++i) {
      const error = this.lengthAt(t) - len
      if (Math.abs(error) <= 1e-7 * length) break

      if (error < 0) min = t
      else max = t

      // Newton's method, or the middle if it leaves the range
      const angle = ((this.theta + t * this.delta) / 180) * Math.PI
      const speed = (this.speedAt(angle) * Math.abs(this.delta) * Math.PI) / 180
      const next = t - error / speed
      t = next > min && next < max ? next : (min + max) / 2
    }

    return this.pointAt(t)
  }

  // Length covered per radian at an angle (in radians)
  speedAt(angle) {
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    const dx = -this.cosφ * this.rx * sin - this.sinφ * this.ry * cos
    const dy = -this.sinφ * this.rx * sin + this.cosφ * this.ry * cos
    return Math.hypot(dx, dy)
  }

  // Points at the angle (in radians) and opposite of it, as far as the arc covers them
  pointsAtAngle(θ) {
    const direction = Math.sign(this.delta)
    const angle = (θ * 180) / Math.PI

    return [angle, angle + 180]
      .map(angle => {
        // distance from the start of the arc in the direction of the arc
        const distance = (direction * (angle - this.theta)) % 360
        return (distance < 0 ? distance + 360 : distance) / Math.abs(this.delta)
      })
      .filter(t => t < 1)
      .map(t => this.pointAt(t))
  }

  splitAt(t) {
    const absDelta = Math.abs(this.delta)
    const delta1 = absDelta * t
    const delta2 = absDelta * (1 - t)

    const pointAtT = this.pointAt(t)

    return [
      new Arc(
        this.p1,
        pointAtT,
        this.rx,
        this.ry,
        this.phi,
        delta1 > 180,
        this.sweep
      ),
      new Arc(
        pointAtT,
        this.p2,
        this.rx,
        this.ry,
        this.phi,
        delta2 > 180,
        this.sweep
      )
    ]
  }

  toPath() {
    return [
      'M',
      this.p1.x,
      this.p1.y,
      'A',
      this.rx,
      this.ry,
      this.phi,
      this.arc,
      this.sweep,
      this.p2.x,
      this.p2.y
    ].join(' ')
  }

  toPathFragment() {
    return [
      'A',
      this.rx,
      this.ry,
      this.phi,
      this.arc,
      this.sweep,
      this.p2.x,
      this.p2.y
    ]
  }

  toString() {
    return `p1: ${this.p1.x.toFixed(4)} ${this.p1.y.toFixed(4)}, p2: ${this.p2.x.toFixed(4)} ${this.p2.y.toFixed(4)}, c: ${this.c.x.toFixed(4)} ${this.c.y.toFixed(4)} theta: ${this.theta.toFixed(4)}, theta2: ${this.theta2.toFixed(4)}, delta: ${this.delta.toFixed(4)}, large: ${this.arc}, sweep: ${this.sweep}`
  }

  transform(matrix) {
    // The axes of the ellipse after the transformation. They are not perpendicular in general
    const { a, b, c, d } = matrix
    const x1 = this.rx * (a * this.cosφ + c * this.sinφ)
    const y1 = this.rx * (b * this.cosφ + d * this.sinφ)
    const x2 = this.ry * (c * this.cosφ - a * this.sinφ)
    const y2 = this.ry * (d * this.cosφ - b * this.sinφ)

    // The singular value decomposition gives the radii and the rotation of the new ellipse
    const e = (x1 + y2) / 2
    const f = (x1 - y2) / 2
    const g = (y1 + x2) / 2
    const h = (y1 - x2) / 2
    const q = Math.hypot(e, h)
    const r = Math.hypot(f, g)
    const rx = q + r
    const ry = Math.abs(q - r)
    // A circle has no direction, only rounding errors would determine it
    const φ = r > 1e-12 * q ? (Math.atan2(g, f) + Math.atan2(h, e)) / 2 : 0

    // The matrix flattens the ellipse. An arc without a radius is a line between its end points,
    // but the flattened arc can reach further than that
    if (ry <= 1e-9 * rx) {
      const axis = new Point(Math.cos(φ), Math.sin(φ))
      const θ = Math.atan2(
        axis.dot(new Point(x2, y2)),
        axis.dot(new Point(x1, y1))
      )
      const points = [this.p1, this.p2, ...this.pointsAtAngle(θ)]
        .map(point => point.transform(matrix))
        .sort((p1, p2) => axis.dot(p1) - axis.dot(p2))

      return new Line(points[0], points[points.length - 1])
    }

    return new Arc(
      this.p1.transform(matrix),
      this.p2.transform(matrix),
      rx,
      ry,
      (φ * 180) / Math.PI,
      this.arc,
      // A reflection reverses the direction
      a * d - b * c < 0 ? !this.sweep : this.sweep
    )
  }
}

class Cubic {
  constructor(p1, c1, c2, p2) {
    if (p1 instanceof Point) {
      this.p1 = new Point(p1)
      this.c1 = new Point(c1)
      this.c2 = new Point(c2)
      this.p2 = new Point(p2)
    } else {
      this.p1 = new Point(p1.p1)
      this.c1 = new Point(p1.c1)
      this.c2 = new Point(p1.c2)
      this.p2 = new Point(p1.p2)
    }
  }

  static fromQuad(p1, c, p2) {
    const c1 = p1.mul(1 / 3).add(c.mul(2 / 3))
    const c2 = c.mul(2 / 3).add(p2.mul(1 / 3))
    return new Cubic(p1, c1, c2, p2)
  }

  bbox() {
    return this.getCloud().bbox()
  }

  findRoots() {
    return this.findRootsX().concat(this.findRootsY())
  }

  findRootsX() {
    return this.findRootsXY(this.p1.x, this.c1.x, this.c2.x, this.p2.x)
  }

  findRootsXY(p1, p2, p3, p4) {
    const a = 3 * (-p1 + 3 * p2 - 3 * p3 + p4)
    const b = 6 * (p1 - 2 * p2 + p3)
    const c = 3 * (p2 - p1)
    const coefficientTolerance =
      Number.EPSILON * 64 * Math.max(Math.abs(a), Math.abs(b), Math.abs(c), 1)

    if (Math.abs(a) <= coefficientTolerance) {
      if (Math.abs(b) <= coefficientTolerance) return []
      return [-c / b].filter(function (el) {
        return el > 0 && el < 1
      })
    }

    const discriminant = b * b - 4 * a * c
    const discriminantTolerance =
      Number.EPSILON * 64 * Math.max(b * b, Math.abs(4 * a * c), 1)
    if (discriminant < -discriminantTolerance) return []
    if (Math.abs(discriminant) <= discriminantTolerance) {
      return [-b / (2 * a)].filter(function (el) {
        return el > 0 && el < 1
      })
    }

    // Avoid cancellation when b and sqrt(discriminant) are nearly equal.
    const q = -(b + Math.sign(b || 1) * Math.sqrt(discriminant)) / 2
    return [q / a, c / q].filter(function (el) {
      return el > 0 && el < 1
    })
  }

  findRootsY() {
    return this.findRootsXY(this.p1.y, this.c1.y, this.c2.y, this.p2.y)
  }

  flatness() {
    let ux = Math.pow(3 * this.c1.x - 2 * this.p1.x - this.p2.x, 2)
    let uy = Math.pow(3 * this.c1.y - 2 * this.p1.y - this.p2.y, 2)
    const vx = Math.pow(3 * this.c2.x - 2 * this.p2.x - this.p1.x, 2)
    const vy = Math.pow(3 * this.c2.y - 2 * this.p2.y - this.p1.y, 2)

    if (ux < vx) {
      ux = vx
    }
    if (uy < vy) {
      uy = vy
    }

    return ux + uy
  }

  getCloud() {
    const points = this.findRoots()
      .filter(root => root !== 0 && root !== 1)
      .map(root => this.pointAt(root))
      .concat(this.p1, this.p2)

    return new PointCloud(points)
  }

  length() {
    return this.lengthAt()
  }

  lengthAt(t = 1) {
    const curves = this.splitAt(t)[0].makeFlat(t)

    let length = 0
    for (let i = 0, len = curves.length; i < len; ++i) {
      length += curves[i].p2.sub(curves[i].p1).abs()
    }

    return length
  }

  makeFlat(t) {
    if (this.flatness() > 0.15) {
      return this.splitAt(0.5)
        .map(function (el) {
          return el.makeFlat(t * 0.5)
        })
        .reduce(function (last, current) {
          return last.concat(current)
        }, [])
    } else {
      this.t_value = t
      return [this]
    }
  }

  pointAt(t) {
    return new Point(
      (1 - t) * (1 - t) * (1 - t) * this.p1.x +
        3 * (1 - t) * (1 - t) * t * this.c1.x +
        3 * (1 - t) * t * t * this.c2.x +
        t * t * t * this.p2.x,
      (1 - t) * (1 - t) * (1 - t) * this.p1.y +
        3 * (1 - t) * (1 - t) * t * this.c1.y +
        3 * (1 - t) * t * t * this.c2.y +
        t * t * t * this.p2.y
    )
  }

  pointAtLength(len) {
    let t = 0

    // Walk along the same flat pieces which are used to measure the length
    for (const curve of this.makeFlat(1)) {
      const length = curve.p2.sub(curve.p1).abs()
      if (length >= len) {
        return this.pointAt(t + (length && (len / length) * curve.t_value))
      }
      len -= length
      t += curve.t_value
    }

    return this.pointAt(1)
  }

  splitAt(z) {
    const x = this.splitAtScalar(z, 'x')
    const y = this.splitAtScalar(z, 'y')

    const a = new Cubic(
      new Point(x[0][0], y[0][0]),
      new Point(x[0][1], y[0][1]),
      new Point(x[0][2], y[0][2]),
      new Point(x[0][3], y[0][3])
    )

    const b = new Cubic(
      new Point(x[1][0], y[1][0]),
      new Point(x[1][1], y[1][1]),
      new Point(x[1][2], y[1][2]),
      new Point(x[1][3], y[1][3])
    )

    return [a, b]
  }

  splitAtScalar(z, p) {
    const p1 = this.p1[p]
    const p2 = this.c1[p]
    const p3 = this.c2[p]
    const p4 = this.p2[p]

    const t =
      z * z * z * p4 -
      3 * z * z * (z - 1) * p3 +
      3 * z * (z - 1) * (z - 1) * p2 -
      (z - 1) * (z - 1) * (z - 1) * p1

    return [
      [
        p1,
        z * p2 - (z - 1) * p1,
        z * z * p3 - 2 * z * (z - 1) * p2 + (z - 1) * (z - 1) * p1,
        t
      ],
      [
        t,
        z * z * p4 - 2 * z * (z - 1) * p3 + (z - 1) * (z - 1) * p2,
        z * p4 - (z - 1) * p3,
        p4
      ]
    ]
  }

  toPath() {
    return ['M', this.p1.x, this.p1.y].concat(this.toPathFragment()).join(' ')
  }

  toPathFragment() {
    return [
      'C',
      this.c1.x,
      this.c1.y,
      this.c2.x,
      this.c2.y,
      this.p2.x,
      this.p2.y
    ]
  }

  transform(matrix) {
    this.p1.transformO(matrix)
    this.c1.transformO(matrix)
    this.c2.transformO(matrix)
    this.p2.transformO(matrix)
    return this
  }
}

class Line {
  constructor(x1, y1, x2, y2) {
    if (x1 instanceof Object) {
      this.p1 = new Point(x1)
      this.p2 = new Point(y1)
    } else {
      this.p1 = new Point(x1, y1)
      this.p2 = new Point(x2, y2)
    }
  }

  bbox() {
    return this.getCloud().bbox()
  }

  getCloud() {
    return new PointCloud([this.p1, this.p2])
  }

  length() {
    return this.p2.sub(this.p1).abs()
  }

  pointAt(t) {
    const vec = this.p2.sub(this.p1).mul(t)
    return this.p1.add(vec)
  }

  pointAtLength(len) {
    return this.pointAt(len / (this.length() || 1))
  }

  toPath() {
    return ['M', this.p1.x, this.p1.y, this.p2.x, this.p2.y].join(' ')
  }

  toPathFragment() {
    return ['L', this.p2.x, this.p2.y]
  }

  transform(matrix) {
    this.p1.transformO(matrix)
    this.p2.transformO(matrix)
    return this
  }
}

export const pathBBox = function (d) {
  return pathParser(d).reduce((l, c) => l.merge(c.bbox()), new NoBox())
}

export class PathSegmentArray extends Array {
  bbox() {
    return this.reduce((l, c) => l.merge(c.bbox()), new NoBox())
  }

  cloud() {
    return this.reduce(
      (cloud, segment) => segment.getCloud().merge(cloud),
      new PointCloud()
    )
  }

  merge(other) {
    return this.concat(other)
  }

  transform(matrix) {
    return this.map(segment => segment.transform(matrix))
  }
}

export const getPathSegments = function (d) {
  return new PathSegmentArray(...pathParser(d))
}

export const pointAtLength = function (d, len) {
  const segs = pathParser(d)

  const segLengths = segs.map(el => el.length())

  const length = segLengths.reduce((l, c) => l + c, 0)

  const t = len / length

  // FIXME: Pop Move before using shortcut?
  // shortcut for trivial cases
  if (t >= 1) {
    // Check if there is a p2. If not, use p1
    if (segs[segs.length - 1].p2) {
      return segs[segs.length - 1].p2.native()
    } else {
      return segs[segs.length - 1].p1.native()
    }
  }

  if (t <= 0) return segs[0].p1.native()

  // remove move commands at the very end of the path
  while (segs[segs.length - 1] instanceof Move) segs.pop()

  // The last segment also takes what is left because of rounding errors
  let i = 0
  while (i < segs.length - 1 && len >= segLengths[i]) len -= segLengths[i++]

  return segs[i].pointAtLength(len).native()
}

export const length = function (d) {
  return pathParser(d).reduce((l, c) => l + c.length(), 0)
}

export const debug = function (node) {
  const parse = pathParser(node.getAttribute('d'))

  const ret = {
    paths: parse.map(el => el.toPath()),
    fragments: parse.map(el => el.toPathFragment().join(' ')),
    bboxs: parse.map(el => {
      const box = el.bbox()
      return [box.x, box.y, box.width, box.height]
    }),
    bbox: parse.reduce((l, c) => l.merge(c.bbox()), new NoBox()),
    bboxsTransformed: parse.map(el => {
      return el.getCloud().transform(node.matrixify()).bbox()
    })
  }

  return Object.assign({}, ret, {
    bboxTransformed: ret.bboxsTransformed.reduce(
      (l, c) => l.merge(c),
      new NoBox()
    )
  })
}

export const getCloud = d => {
  return pathParser(d).reduce(
    (cloud, segment) => segment.getCloud().merge(cloud),
    new PointCloud()
  )
}

export const pathFrom = {
  box({ x, y, width, height }) {
    return `M ${x} ${y} h ${width} v ${height} H ${x} V ${y}`
  },
  rect(node) {
    const width = parseFloat(node.getAttribute('width')) || 0
    const height = parseFloat(node.getAttribute('height')) || 0
    const x = parseFloat(node.getAttribute('x')) || 0
    const y = parseFloat(node.getAttribute('y')) || 0
    return `M ${x} ${y} h ${width} v ${height} H ${x} V ${y}`
  },
  circle(node) {
    const r = parseFloat(node.getAttribute('r')) || 0
    const x = parseFloat(node.getAttribute('cx')) || 0
    const y = parseFloat(node.getAttribute('cy')) || 0

    if (r === 0) return 'M0 0'

    return `M ${x - r} ${y} A ${r} ${r} 0 0 0 ${x + r} ${y} A ${r} ${r} 0 0 0 ${x - r} ${y}`
  },
  ellipse(node) {
    const rx = parseFloat(node.getAttribute('rx')) || 0
    const ry = parseFloat(node.getAttribute('ry')) || 0
    const x = parseFloat(node.getAttribute('cx')) || 0
    const y = parseFloat(node.getAttribute('cy')) || 0

    return `M ${x - rx} ${y} A ${rx} ${ry} 0 0 0 ${x + rx} ${y} A ${rx} ${ry} 0 0 0 ${x - rx} ${y}`
  },
  line(node) {
    const x1 = parseFloat(node.getAttribute('x1')) || 0
    const x2 = parseFloat(node.getAttribute('x2')) || 0
    const y1 = parseFloat(node.getAttribute('y1')) || 0
    const y2 = parseFloat(node.getAttribute('y2')) || 0

    return `M ${x1} ${y1} L ${x2} ${y2}`
  },
  polygon(node) {
    return `M ${node.getAttribute('points')} z`
  },
  polyline(node) {
    return `M ${node.getAttribute('points')}`
  }
}
