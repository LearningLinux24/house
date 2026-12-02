import * as THREE from 'three';
import { PLAYER_CONFIG } from '../config/constants.js';

export class Player {
  constructor(spawnPoint, collisionSystem) {
    this.collision = collisionSystem;
    this.config = PLAYER_CONFIG;

    this.position = new THREE.Vector3(spawnPoint.x, spawnPoint.elev, -spawnPoint.y_spec);
    this.feetElevation = spawnPoint.elev;
    this.initialYaw = spawnPoint.yaw ?? 0;
    this.velocityY = 0;
    this.isGrounded = true;

    // Gym Roof Water-Tank Ladder state
    this.ladderState = 'none'; // 'none' | 'climbing' | 'auto_up' | 'auto_down' | 'mounting_top' | 'dismounting_top'
    this.ladderPrompt = null;
    this.ladderPhaseTimer = 0;
    this._ladderDismountStartX = 0;
    this._lastClimbDir = 1;
    this._ignoreLadderUpUntilRelease = false;

    // Reusable scratch objects to eliminate per-frame GC allocations
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
  }

  get isClimbingLadder() {
    return this.ladderState !== 'none';
  }

  _getLadderZoneInfo() {
    const s = this.collision ? this.collision.scale : PLAYER_CONFIG.height / 5.8;
    const xs = this.position.x / s;
    const ys = -this.position.z / s;
    const elevS = this.feetElevation / s;

    const nearBottom =
      elevS >= 21.5 && elevS <= 24.0 &&
      xs >= 14.70 && xs <= 16.95 &&
      ys >= 17.20 && ys <= 19.90;

    const nearTop =
      elevS >= 31.0 && elevS <= 34.2 &&
      xs >= 11.20 && xs <= 14.95 &&
      ys >= 16.60 && ys <= 20.40;

    return { s, xs, ys, elevS, nearBottom, nearTop };
  }

  triggerLadderInteract(ui) {
    const { s, nearBottom, nearTop } = this._getLadderZoneInfo();

    if (this.ladderState === 'none') {
      if (nearBottom) {
        this.ladderState = 'auto_up';
        this.isGrounded = false;
        this.velocityY = 0;
        this.feetElevation = Math.max(22.65 * s, this.feetElevation);
        if (ui) ui.showToast('🪜 Climbing up to Water Tank Deck...', 2000);
        return true;
      }
      if (nearTop) {
        this.ladderState = 'dismounting_top';
        this.ladderPhaseTimer = 0;
        this._ladderDismountStartX = this.position.x;
        this._ignoreLadderUpUntilRelease = false;
        this.isGrounded = false;
        this.velocityY = 0;
        if (ui) ui.showToast('🪜 Climbing down to Terrace...', 2000);
        return true;
      }
      return false;
    }

    // Pressing E again while climbing toggles auto direction
    this._ignoreLadderUpUntilRelease = false;
    if (this.ladderState === 'auto_up') {
      this.ladderState = 'auto_down';
    } else if (this.ladderState === 'auto_down') {
      this.ladderState = 'auto_up';
    } else if (this.ladderState === 'climbing') {
      this.ladderState = (this._lastClimbDir >= 0) ? 'auto_down' : 'auto_up';
    }
    return true;
  }

  _updateLadderState(dt, input, camera) {
    const s = this.collision ? this.collision.scale : PLAYER_CONFIG.height / 5.8;
    const ladderClimbX = 15.22 * s;
    const ladderClimbZ = -18.55 * s;
    const terraceReleaseX = 15.85 * s;
    const roofStandX = 13.05 * s;
    const terraceElev = 22.50 * s;
    const roofElev = 32.00 * s;
    const parapetClearElev = 33.45 * s;

    if (this.ladderState === 'mounting_top') {
      this.ladderPhaseTimer += dt;
      const t = Math.min(1, this.ladderPhaseTimer / 0.36);
      const smooth = t * t * (3 - 2 * t);
      this.position.x = THREE.MathUtils.lerp(ladderClimbX, roofStandX, smooth);
      this.position.z = ladderClimbZ;
      this.feetElevation = Math.sin(t * Math.PI) * 0.45 * s + THREE.MathUtils.lerp(parapetClearElev, roofElev, smooth);
      this.position.y = this.feetElevation + this.config.eyeHeight;
      if (t >= 1) {
        this.position.x = roofStandX;
        this.feetElevation = roofElev;
        this.position.y = this.feetElevation + this.config.eyeHeight;
        this.isGrounded = true;
        this.velocityY = 0;
        this.ladderState = 'none';
      }
      return;
    }

    if (this.ladderState === 'dismounting_top') {
      this.ladderPhaseTimer += dt;
      const t = Math.min(1, this.ladderPhaseTimer / 0.38);
      const smooth = t * t * (3 - 2 * t);
      this.position.x = THREE.MathUtils.lerp(this._ladderDismountStartX, ladderClimbX, smooth);
      this.position.z = THREE.MathUtils.lerp(this.position.z, ladderClimbZ, Math.min(1, dt * 12));
      this.feetElevation = Math.sin(t * Math.PI) * 1.45 * s + THREE.MathUtils.lerp(roofElev, parapetClearElev - 0.5 * s, smooth);
      this.position.y = this.feetElevation + this.config.eyeHeight;
      if (t >= 1) {
        this.position.x = ladderClimbX;
        this.position.z = ladderClimbZ;
        this.feetElevation = parapetClearElev - 0.5 * s;
        this.ladderState = 'auto_down';
      }
      return;
    }

    // Vertical rung climbing ('climbing' | 'auto_up' | 'auto_down')
    this.position.x = THREE.MathUtils.lerp(this.position.x, ladderClimbX, Math.min(1, dt * 14));
    this.position.z = THREE.MathUtils.lerp(this.position.z, ladderClimbZ, Math.min(1, dt * 14));

    const climbSpeed = 5.4 * s;
    const rawGoUpInput = input.keys.forward || input.keys.jump || (input.moveVector && input.moveVector.y < -0.2);
    if (!rawGoUpInput) {
      this._ignoreLadderUpUntilRelease = false;
    }
    const goUpInput = !this._ignoreLadderUpUntilRelease && rawGoUpInput;
    const goDownInput = input.keys.backward || (input.moveVector && input.moveVector.y > 0.2);

    if (this.ladderState === 'auto_up' && goDownInput) {
      this.ladderState = 'climbing';
    } else if (this.ladderState === 'auto_down' && goUpInput) {
      this.ladderState = 'climbing';
    }

    let climbVel = 0;
    if (this.ladderState === 'auto_up') climbVel = climbSpeed;
    else if (this.ladderState === 'auto_down') climbVel = -climbSpeed;
    else if (goUpInput) climbVel = climbSpeed;
    else if (goDownInput) climbVel = -climbSpeed;
    if (climbVel !== 0) this._lastClimbDir = Math.sign(climbVel);

    this.feetElevation += climbVel * dt;

    // Reached top parapet clearance -> step onto Gym Water-Tank Roof
    if (this.feetElevation >= parapetClearElev && climbVel >= 0) {
      this.feetElevation = parapetClearElev;
      this.ladderState = 'mounting_top';
      this.ladderPhaseTimer = 0;
      this.ladderPrompt = null;
      return;
    }

    // Reached bottom terrace floor -> dismount onto Terrace with clean 16.05*s clearance
    if (this.feetElevation <= terraceElev && climbVel < 0) {
      this.feetElevation = terraceElev;
      this.position.x = 16.05 * s;
      this.position.z = ladderClimbZ;
      this.isGrounded = true;
      this.velocityY = 0;
      this.ladderState = 'none';
    }

    // Update camera direction hint cleanly + position height
    this.ladderPrompt = '[W/S] Climb Rungs • [E] Reverse';
    this.position.y = this.feetElevation + this.config.eyeHeight;
  }

  update(delta, input, camera, yawOverride = null) {
    const dt = Math.min(delta, 0.05);

    if (this.ladderState !== 'none') {
      this._updateLadderState(dt, input, camera);
      return;
    }

    const { s, xs, nearBottom, nearTop } = this._getLadderZoneInfo();
    this.ladderPrompt = nearBottom
      ? '[E] Climb Up Water-Tank Ladder (or W on rungs)'
      : (nearTop ? '[E] Climb Down Ladder (or walk into gap / Jump off roof)' : null);

    let effectiveYaw = yawOverride;
    if (effectiveYaw === null || effectiveYaw === undefined) {
      this._euler.setFromQuaternion(camera.quaternion);
      effectiveYaw = this._euler.y;
    }

    // Enter ladder manually when facing rungs (-X) at bottom base, OR stepping into top ladder gap (+X) from roof
    if (nearBottom && xs <= 16.05 && input.keys.forward) {
      const fwdX = -Math.sin(effectiveYaw);
      if (fwdX < -0.35) {
        this.ladderState = 'climbing';
        this.isGrounded = false;
        this.velocityY = 0;
        this.feetElevation = Math.max(22.65 * s, this.feetElevation);
        this._updateLadderState(dt, input, camera);
        return;
      }
    } else if (nearTop && xs >= 13.55 && (input.keys.forward || input.keys.backward || (input.moveVector && Math.abs(input.moveVector.y) > 0.2))) {
      const fwdX = -Math.sin(effectiveYaw);
      const movingIntoGap = (input.keys.forward && fwdX > 0.25) || (input.keys.backward && fwdX < -0.25);
      if (movingIntoGap) {
        this.ladderState = 'dismounting_top';
        this.ladderPhaseTimer = 0;
        this._ladderDismountStartX = this.position.x;
        this._ignoreLadderUpUntilRelease = true;
        this.isGrounded = false;
        this.velocityY = 0;
        this._updateLadderState(dt, input, camera);
        return;
      }
    }
    const hasMoveVector = input.moveVector && (Math.abs(input.moveVector.x) > 0.05 || Math.abs(input.moveVector.y) > 0.05);
    const isMoving = hasMoveVector || input.keys.forward || input.keys.backward || input.keys.left || input.keys.right;
    const speed = input.keys.sprint ? this.config.speed * this.config.sprintMultiplier : this.config.speed;

    // 1. Jump initiation (only when grounded on solid floor)
    if (input.keys.jump && this.isGrounded) {
      this.velocityY = this.config.jumpForce;
      this.isGrounded = false;
    }

    // 2. Vertical air physics (gravity, velocity & overhead slab/lintel clearance)
    if (!this.isGrounded) {
      this.velocityY -= this.config.gravity * dt;
      this.feetElevation += this.velocityY * dt;
      if (this.velocityY > 0 && this.collision.getCeilingElevation) {
        const ceilY = this.collision.getCeilingElevation(this.position.x, this.position.z, this.feetElevation, this.config.height);
        const maxFeetY = ceilY - this.config.height;
        if (this.feetElevation > maxFeetY) {
          this.feetElevation = maxFeetY;
          this.velocityY = 0;
        }
      }
    }

    // 3. Horizontal movement & wall collisions
    if (isMoving) {
      let moveX = 0;
      let moveZ = 0;

      if (hasMoveVector) {
        moveX = input.moveVector.x;
        moveZ = input.moveVector.y;
      } else {
        if (input.keys.forward) moveZ -= 1;
        if (input.keys.backward) moveZ += 1;
        if (input.keys.left) moveX -= 1;
        if (input.keys.right) moveX += 1;
      }

      const len = Math.hypot(moveX, moveZ);
      if (len > 0.001) {
        const factor = hasMoveVector ? Math.min(1.0, len) / len : 1.0 / len;
        moveX *= factor;
        moveZ *= factor;

        // Use player heading yaw (unwrapped in 3rd-person front POV)
        this._forward.set(0, 0, -1).applyAxisAngle(this._up, effectiveYaw);
        this._right.set(1, 0, 0).applyAxisAngle(this._up, effectiveYaw);

        this._moveDir.set(0, 0, 0)
          .addScaledVector(this._forward, -moveZ)
          .addScaledVector(this._right, moveX)
          .normalize();

        const totalDist = speed * dt;
        const maxSubstepDist = this.config.radius * 0.40;
        const steps = Math.min(6, Math.max(1, Math.ceil(totalDist / maxSubstepDist)));
        const stepDt = dt / steps;
        const maxStepUp = this.isGrounded
          ? this.config.stepMaxHeight
          : (0.6 * this.config.stepMaxHeight);

        for (let sIdx = 0; sIdx < steps; sIdx++) {
          const candX = this.position.x + this._moveDir.x * speed * stepDt;
          const candZ = this.position.z + this._moveDir.z * speed * stepDt;

          // Resolve horizontal collisions first so oblique sliding along obstacles works cleanly
          const [cleanX, cleanZ] = this.collision.resolveWallCollisions(
            candX,
            candZ,
            this.config.radius,
            this.feetElevation
          );

          const targetFloorElev = this.collision.getFloorElevation(cleanX, cleanZ, this.feetElevation);
          if (targetFloorElev - this.feetElevation <= maxStepUp) {
            this.position.x = cleanX;
            this.position.z = cleanZ;
          } else {
            // Try sliding along X and Z independently before stopping
            const [slideX, slideXZ] = this.collision.resolveWallCollisions(candX, this.position.z, this.config.radius, this.feetElevation);
            if (this.collision.getFloorElevation(slideX, slideXZ, this.feetElevation) - this.feetElevation <= maxStepUp) {
              this.position.x = slideX;
              this.position.z = slideXZ;
            } else {
              const [slideZX, slideZ] = this.collision.resolveWallCollisions(this.position.x, candZ, this.config.radius, this.feetElevation);
              if (this.collision.getFloorElevation(slideZX, slideZ, this.feetElevation) - this.feetElevation <= maxStepUp) {
                this.position.x = slideZX;
                this.position.z = slideZ;
              } else {
                break;
              }
            }
          }
        }
      }
    }

    // 4. Grounding & surface snapping
    const surfaceElev = this.collision.getFloorElevation(this.position.x, this.position.z, this.feetElevation);

    if (!this.isGrounded) {
      // Landing on floor
      if (this.feetElevation <= surfaceElev) {
        this.feetElevation = surfaceElev;
        this.velocityY = 0;
        this.isGrounded = true;
      }
    } else if (this.feetElevation - surfaceElev > this.config.stepMaxHeight) {
      // Check ledge drop BEFORE snapping so stepping off high ledges smoothly transitions to falling
      this.isGrounded = false;
      this.velocityY = 0;
    } else {
      // Smooth elevation tracking on slopes and stairs with clamped snap alpha
      this.feetElevation += (surfaceElev - this.feetElevation) * Math.min(1.0, this.config.groundSnapSpeed * dt);
    }

    // 5. Camera height is feet elevation + human eye height
    this.position.y = this.feetElevation + this.config.eyeHeight;
  }

  teleport(x, y_spec, elev) {
    this.ladderState = 'none';
    this.ladderPrompt = null;
    this.ladderPhaseTimer = 0;
    this.position.x = x;
    this.position.z = -y_spec;
    this.feetElevation = elev;
    this.velocityY = 0;
    this.isGrounded = true;
    this.position.y = this.feetElevation + this.config.eyeHeight;
  }
}
