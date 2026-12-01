import * as THREE from 'three';
import { PLAYER_CONFIG } from '../config/constants.js';

export class Player {
  constructor(spawnPoint, collisionSystem) {
    this.collision = collisionSystem;
    this.config = PLAYER_CONFIG;

    this.position = new THREE.Vector3(spawnPoint.x, spawnPoint.elev, -spawnPoint.y_spec);
    this.feetElevation = spawnPoint.elev;
    this.velocityY = 0;
    this.isGrounded = true;

    // Gym Roof Water-Tank Ladder state
    this.ladderState = 'none'; // 'none' | 'climbing' | 'auto_up' | 'auto_down' | 'mounting_top' | 'dismounting_top'
    this.ladderPrompt = null;
    this.ladderPhaseTimer = 0;
    this._ladderDismountStartX = 0;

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
      elevS >= 31.0 && elevS <= 33.2 &&
      xs >= 11.75 && xs <= 14.35 &&
      ys >= 17.20 && ys <= 19.90;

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
        this.isGrounded = false;
        this.velocityY = 0;
        if (ui) ui.showToast('🪜 Climbing down to Terrace...', 2000);
        return true;
      }
      return false;
    }

    // Pressing E again while climbing toggles auto direction or steps off at base
    if (this.ladderState === 'auto_up' || (this.ladderState === 'climbing' && this.feetElevation < 24.0 * s)) {
      this.ladderState = 'auto_down';
    } else if (this.ladderState === 'auto_down') {
      this.ladderState = 'auto_up';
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
    const goUpInput = input.keys.forward || input.keys.jump || (input.moveVector && input.moveVector.y < -0.2);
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

    this.feetElevation += climbVel * dt;

    // Reached top parapet clearance -> step onto Gym Water-Tank Roof
    if (this.feetElevation >= parapetClearElev && climbVel >= 0) {
      this.feetElevation = parapetClearElev;
      this.ladderState = 'mounting_top';
      this.ladderPhaseTimer = 0;
      this.ladderPrompt = null;
      return;
    }

    // Reached bottom terrace floor -> dismount onto Terrace
    if (this.feetElevation <= terraceElev && climbVel < 0) {
      this.feetElevation = terraceElev;
      this.position.x = terraceReleaseX;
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
      : (nearTop ? '[E] Climb Down Ladder to Terrace' : null);

    let effectiveYaw = yawOverride;
    if (effectiveYaw === null || effectiveYaw === undefined) {
      this._euler.setFromQuaternion(camera.quaternion);
      effectiveYaw = this._euler.y;
    }

    // Allow manual walk-on onto ladder when pressing Forward toward rungs at base, or Jump at top rung opening
    if (nearBottom && xs <= 15.85 && (input.keys.forward || input.keys.jump)) {
      const fwdX = -Math.sin(effectiveYaw);
      if (fwdX < -0.25 || input.keys.jump) {
        this.ladderState = 'climbing';
        this.isGrounded = false;
        this.velocityY = 0;
        this.feetElevation = Math.max(22.65 * s, this.feetElevation);
        this._updateLadderState(dt, input, camera);
        return;
      }
    }
    if (nearTop && xs >= 13.35 && input.keys.jump) {
      this.ladderState = 'dismounting_top';
      this.ladderPhaseTimer = 0;
      this._ladderDismountStartX = this.position.x;
      this.isGrounded = false;
      this.velocityY = 0;
      this._updateLadderState(dt, input, camera);
      return;
    }
    const hasMoveVector = input.moveVector && (Math.abs(input.moveVector.x) > 0.05 || Math.abs(input.moveVector.y) > 0.05);
    const isMoving = hasMoveVector || input.keys.forward || input.keys.backward || input.keys.left || input.keys.right;
    const speed = input.keys.sprint ? this.config.speed * this.config.sprintMultiplier : this.config.speed;

    // 1. Jump initiation (only when grounded on solid floor)
    if (input.keys.jump && this.isGrounded) {
      this.velocityY = this.config.jumpForce;
      this.isGrounded = false;
    }

    // 2. Vertical air physics (gravity & velocity)
    if (!this.isGrounded) {
      this.velocityY -= this.config.gravity * dt;
      this.feetElevation += this.velocityY * dt;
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
      }

      const totalDist = speed * dt;
      // Substepping: ensure each step moves less than player radius * 0.4 (~0.20 ft)
      // to completely eliminate tunneling through thin closed doors and walls during fast sprint
      const maxSubstepDist = this.config.radius * 0.40;
      const steps = Math.min(6, Math.max(1, Math.ceil(totalDist / maxSubstepDist)));
      const stepDt = dt / steps;

      for (let sIdx = 0; sIdx < steps; sIdx++) {
        const nextX = this.position.x + this._moveDir.x * speed * stepDt;
        const nextZ = this.position.z + this._moveDir.z * speed * stepDt;

        // Sample step elevation before confirming move
        const targetFloorElev = this.collision.getFloorElevation(nextX, nextZ, this.feetElevation);
        const elevDiff = targetFloorElev - this.feetElevation;

        // Allow stepping up risers within stepMaxHeight when grounded or jumping
        const canStep = this.isGrounded
          ? (elevDiff <= this.config.stepMaxHeight)
          : (elevDiff <= 0.6 * this.config.stepMaxHeight);

        if (canStep) {
          // Resolve horizontal wall collisions
          const [cleanX, cleanZ] = this.collision.resolveWallCollisions(
            nextX,
            nextZ,
            this.config.radius,
            this.feetElevation
          );

          this.position.x = cleanX;
          this.position.z = cleanZ;
        } else {
          // Stopped by vertical barrier higher than step clearance
          break;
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
    } else {
      // Smooth elevation tracking on slopes and stairs
      this.feetElevation += (surfaceElev - this.feetElevation) * this.config.groundSnapSpeed * dt;

      // Detect walking off a high ledge
      if (this.feetElevation - surfaceElev > this.config.stepMaxHeight) {
        this.isGrounded = false;
        this.velocityY = 0;
      }
    }

    // 5. Camera height is feet elevation + human eye height
    this.position.y = this.feetElevation + this.config.eyeHeight;
  }

  teleport(x, y_spec, elev) {
    this.position.x = x;
    this.position.z = -y_spec;
    this.feetElevation = elev;
    this.velocityY = 0;
    this.isGrounded = true;
    this.position.y = this.feetElevation + this.config.eyeHeight;
  }
}
