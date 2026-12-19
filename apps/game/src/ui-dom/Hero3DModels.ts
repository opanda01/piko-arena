import * as THREE from "three";

function mat(color: number, roughness = 0.45, metalness = 0.12, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

function addEyes(parent: THREE.Group, y: number, z: number, eyeColor = 0x1e1610, glow = false): void {
  const m = glow
    ? mat(eyeColor, 0.2, 0.1, eyeColor, 1.1)
    : mat(eyeColor, 0.15, 0.05);
  const geo = new THREE.SphereGeometry(0.075, 14, 12);
  const left = new THREE.Mesh(geo, m);
  left.position.set(-0.14, y, z);
  const right = new THREE.Mesh(geo, m);
  right.position.set(0.14, y, z);
  parent.add(left, right);

  if (!glow) {
    const shineGeo = new THREE.SphereGeometry(0.026, 8, 8);
    const shineMat = mat(0xffffff, 0.1, 0, 0xffffff, 0.6);
    const s1 = new THREE.Mesh(shineGeo, shineMat);
    s1.position.set(-0.12, y + 0.025, z + 0.055);
    const s2 = new THREE.Mesh(shineGeo, shineMat);
    s2.position.set(0.16, y + 0.025, z + 0.055);
    parent.add(s1, s2);
  }
}

function addFeet(parent: THREE.Group, color: number): void {
  const m = mat(color, 0.55, 0.1);
  const geo = new THREE.CapsuleGeometry(0.11, 0.12, 8, 12);
  const l = new THREE.Mesh(geo, m);
  l.position.set(-0.19, -0.78, 0.04);
  l.rotation.x = Math.PI / 2;
  const r = new THREE.Mesh(geo, m);
  r.position.set(0.19, -0.78, 0.04);
  r.rotation.x = Math.PI / 2;
  parent.add(l, r);
}

function addChibiBody(
  parent: THREE.Group,
  bodyColor: number,
  headColor: number,
  footColor: number,
  metal = 0.12
): { head: THREE.Mesh; torso: THREE.Mesh } {
  const torso = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.34, 10, 18),
    mat(bodyColor, 0.45, metal)
  );
  torso.position.y = -0.34;
  parent.add(torso);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 22, 18),
    mat(headColor, 0.45, 0.06)
  );
  head.position.y = 0.28;
  parent.add(head);

  // Cute round hands
  const handGeo = new THREE.SphereGeometry(0.11, 12, 10);
  const handMat = mat(headColor, 0.5, 0.05);
  const lh = new THREE.Mesh(handGeo, handMat);
  lh.position.set(-0.42, -0.26, 0.12);
  const rh = new THREE.Mesh(handGeo, handMat);
  rh.position.set(0.42, -0.26, 0.12);
  parent.add(lh, rh);

  addFeet(parent, footColor);
  return { head, torso };
}

/**
 * Builds a stylized, full-body 3D chibi figurine (Brawl Stars / Clash Mini proportions)
 * for each of the 12 Piko Arena characters.
 */
export function buildProceduralHero3D(unitId: string): THREE.Group {
  const g = new THREE.Group();

  switch (unitId) {
    case "sovalye": {
      addChibiBody(g, 0x2563eb, 0xfed7aa, 0x1e3a8a, 0.48);
      addEyes(g, 0.28, 0.36);

      // Steel knight helmet + visor + crest
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.44, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
        mat(0x3b82f6, 0.28, 0.65)
      );
      helm.position.y = 0.32;
      g.add(helm);

      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.14, 0.22),
        mat(0x94a3b8, 0.22, 0.78)
      );
      visor.position.set(0, 0.42, 0.34);
      g.add(visor);

      const plume = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.26, 0.46),
        mat(0xfacc15, 0.35, 0.25)
      );
      plume.position.set(0, 0.76, -0.02);
      g.add(plume);

      // Pauldrons
      const pGeo = new THREE.SphereGeometry(0.18, 14, 12);
      const pMat = mat(0x60a5fa, 0.26, 0.7);
      const pl = new THREE.Mesh(pGeo, pMat);
      pl.position.set(-0.4, -0.1, 0);
      const pr = new THREE.Mesh(pGeo, pMat);
      pr.position.set(0.4, -0.1, 0);
      g.add(pl, pr);

      // Glowing cyan shield
      const shield = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.58, 0.1),
        mat(0x1d4ed8, 0.3, 0.55)
      );
      shield.position.set(0.42, -0.22, 0.28);
      shield.rotation.y = -0.35;
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        mat(0x38bdf8, 0.15, 0.2, 0x38bdf8, 0.9)
      );
      core.position.set(0.44, -0.22, 0.34);
      g.add(shield, core);

      // Silver sword
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.64, 0.04),
        mat(0xe2e8f0, 0.2, 0.85)
      );
      blade.position.set(-0.46, 0.04, 0.22);
      blade.rotation.z = 0.2;
      g.add(blade);
      break;
    }

    case "tas_golem": {
      // Chunky mossy stone golem
      const stoneMat = mat(0x78716c, 0.85, 0.05);
      const darkStone = mat(0x57534e, 0.9, 0.05);
      const mossMat = mat(0x65a30d, 0.8, 0.02);

      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), stoneMat);
      body.position.y = -0.12;
      body.scale.set(1.08, 1.0, 0.92);
      g.add(body);

      const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), darkStone);
      head.position.set(0, 0.42, 0.06);
      g.add(head);

      const moss = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mossMat);
      moss.position.set(-0.24, 0.56, -0.04);
      moss.scale.set(1.2, 0.5, 1.0);
      g.add(moss);

      // Giant boulder fists
      const fistGeo = new THREE.DodecahedronGeometry(0.24, 0);
      const fl = new THREE.Mesh(fistGeo, darkStone);
      fl.position.set(-0.62, -0.28, 0.18);
      const fr = new THREE.Mesh(fistGeo, darkStone);
      fr.position.set(0.62, -0.28, 0.18);
      g.add(fl, fr);

      // Glowing blue rune eyes + chest rune
      addEyes(g, 0.44, 0.36, 0x38bdf8, true);
      const rune = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        mat(0x38bdf8, 0.2, 0.1, 0x38bdf8, 1.0)
      );
      rune.position.set(0, -0.06, 0.48);
      g.add(rune);
      addFeet(g, 0x44403c);
      break;
    }

    case "bomba_robot": {
      // Spherical glossy iron bomb body
      const bomb = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 24, 20),
        mat(0x1e293b, 0.28, 0.72)
      );
      bomb.position.y = -0.04;
      g.add(bomb);

      // Brass band + cap
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.51, 0.055, 10, 24),
        mat(0xf59e0b, 0.3, 0.7)
      );
      band.position.y = -0.04;
      band.rotation.x = Math.PI / 2;
      g.add(band);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 0.18, 14),
        mat(0x64748b, 0.3, 0.75)
      );
      cap.position.y = 0.5;
      g.add(cap);

      // Fuse + glowing orange spark
      const fuse = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8),
        mat(0xd6d3d1, 0.8, 0)
      );
      fuse.position.set(0.06, 0.68, 0);
      fuse.rotation.z = -0.35;
      const spark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14, 0),
        mat(0xf97316, 0.1, 0, 0xfacc15, 1.3)
      );
      spark.position.set(0.14, 0.82, 0);
      g.add(fuse, spark);

      // Mechanical arms + glowing yellow eyes
      const armGeo = new THREE.CapsuleGeometry(0.09, 0.24, 8, 10);
      const armMat = mat(0x94a3b8, 0.3, 0.7);
      const al = new THREE.Mesh(armGeo, armMat);
      al.position.set(-0.58, -0.1, 0.1);
      al.rotation.z = 0.4;
      const ar = new THREE.Mesh(armGeo, armMat);
      ar.position.set(0.58, -0.1, 0.1);
      ar.rotation.z = -0.4;
      g.add(al, ar);

      addEyes(g, 0.06, 0.47, 0xfde047, true);
      addFeet(g, 0x475569);
      break;
    }

    case "okcu": {
      addChibiBody(g, 0x059669, 0xfed7aa, 0x78350f);
      addEyes(g, 0.28, 0.36);

      // Forest hood + feather
      const hood = new THREE.Mesh(
        new THREE.ConeGeometry(0.46, 0.52, 18),
        mat(0x10b981, 0.55, 0.05)
      );
      hood.position.set(0, 0.68, -0.04);
      hood.rotation.x = -0.18;
      g.add(hood);

      const feather = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.28, 0.12),
        mat(0xfde047, 0.4, 0.05)
      );
      feather.position.set(0.28, 0.72, -0.04);
      feather.rotation.z = -0.45;
      g.add(feather);

      // Wooden bow + glowing arrow
      const bow = new THREE.Mesh(
        new THREE.TorusGeometry(0.36, 0.045, 8, 20, Math.PI * 1.15),
        mat(0x92400e, 0.65, 0.05)
      );
      bow.position.set(0.44, -0.14, 0.22);
      bow.rotation.z = -Math.PI * 0.55;
      g.add(bow);

      const quiver = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.09, 0.44, 10),
        mat(0x78350f, 0.7, 0.05)
      );
      quiver.position.set(-0.22, -0.12, -0.34);
      quiver.rotation.z = 0.28;
      g.add(quiver);
      break;
    }

    case "keskin_nisanci": {
      addChibiBody(g, 0x0f766e, 0xfed7aa, 0x1e293b, 0.2);
      addEyes(g, 0.28, 0.36);

      // Tactical beret + glowing cyan targeting visor
      const beret = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 18, 12),
        mat(0x134e4a, 0.5, 0.1)
      );
      beret.position.set(-0.04, 0.56, -0.02);
      beret.scale.set(1.12, 0.45, 1.05);
      g.add(beret);

      const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.12, 0.08),
        mat(0x38bdf8, 0.15, 0.2, 0x38bdf8, 0.9)
      );
      visor.position.set(0.14, 0.3, 0.4);
      g.add(visor);

      // Long sniper blaster
      const rifle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, 0.92, 12),
        mat(0x334155, 0.3, 0.75)
      );
      rifle.position.set(0.38, -0.18, 0.34);
      rifle.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 10, 10),
        mat(0xfde047, 0.15, 0.2, 0xfde047, 1.0)
      );
      tip.position.set(0.38, -0.18, 0.8);
      g.add(rifle, tip);
      break;
    }

    case "alev_topu": {
      // Glowing fire elemental
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 22, 18),
        mat(0xf97316, 0.3, 0.05, 0xea580c, 0.55)
      );
      core.position.y = 0.06;
      g.add(core);

      const lower = new THREE.Mesh(
        new THREE.ConeGeometry(0.4, 0.56, 16),
        mat(0xdc2626, 0.35, 0.05, 0xef4444, 0.45)
      );
      lower.position.y = -0.42;
      lower.rotation.x = Math.PI;
      g.add(lower);

      // Crown of flame spikes
      const flameMat = mat(0xfacc15, 0.2, 0, 0xf97316, 0.9);
      const spikes: Array<[number, number, number, number]> = [
        [0, 0.66, 0, 0.24],
        [-0.22, 0.54, 0.06, 0.16],
        [0.22, 0.54, 0.06, 0.16],
        [0, 0.56, -0.2, 0.17],
      ];
      for (const [x, y, z, r] of spikes) {
        const s = new THREE.Mesh(new THREE.ConeGeometry(r, r * 2.2, 10), flameMat);
        s.position.set(x, y, z);
        g.add(s);
      }

      // Orbiting fireball hands
      const orbGeo = new THREE.SphereGeometry(0.14, 12, 10);
      const ol = new THREE.Mesh(orbGeo, flameMat);
      ol.position.set(-0.56, -0.05, 0.18);
      const or = new THREE.Mesh(orbGeo, flameMat);
      or.position.set(0.56, -0.05, 0.18);
      g.add(ol, or);

      addEyes(g, 0.14, 0.42, 0xfef08a, true);
      break;
    }

    case "buz_buyucusu": {
      addChibiBody(g, 0x0284c7, 0xe0f2fe, 0x0c4a6e, 0.2);
      addEyes(g, 0.28, 0.36, 0x38bdf8, true);

      // Pointed frost wizard hat + brim
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 0.54, 0.07, 20),
        mat(0x38bdf8, 0.3, 0.35)
      );
      brim.position.y = 0.56;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.36, 0.62, 16),
        mat(0x0369a1, 0.35, 0.25)
      );
      cone.position.set(0, 0.86, -0.04);
      cone.rotation.x = -0.15;
      g.add(brim, cone);

      // Frost crystal staff
      const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 1.15, 10),
        mat(0x7dd3fc, 0.25, 0.45)
      );
      staff.position.set(0.48, -0.06, 0.18);
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.19, 0),
        mat(0xbae6fd, 0.12, 0.3, 0x38bdf8, 0.95)
      );
      crystal.position.set(0.48, 0.58, 0.18);
      g.add(staff, crystal);
      break;
    }

    case "zehirli_kurbaga": {
      // Cute plump lime poison frog
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 22, 18),
        mat(0x65a30d, 0.35, 0.05)
      );
      body.position.y = -0.16;
      body.scale.set(1.15, 0.92, 1.05);
      g.add(body);

      const belly = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 16, 14),
        mat(0xd9f99d, 0.5, 0.02)
      );
      belly.position.set(0, -0.22, 0.24);
      g.add(belly);

      // Big bulging frog eyes on top
      const bulbGeo = new THREE.SphereGeometry(0.18, 16, 14);
      const bulbMat = mat(0x84cc16, 0.35, 0.05);
      const bl = new THREE.Mesh(bulbGeo, bulbMat);
      bl.position.set(-0.24, 0.32, 0.2);
      const br = new THREE.Mesh(bulbGeo, bulbMat);
      br.position.set(0.24, 0.32, 0.2);
      g.add(bl, br);
      addEyes(g, 0.34, 0.35, 0xfde047, true);

      // Purple poison spots + floating toxic bubble
      const spotMat = mat(0x9333ea, 0.4, 0.05, 0xa855f7, 0.35);
      const sp1 = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), spotMat);
      sp1.position.set(-0.34, -0.02, -0.22);
      const sp2 = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), spotMat);
      sp2.position.set(0.3, -0.1, -0.24);
      const bubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 14, 12),
        mat(0xa3e635, 0.15, 0.1, 0x84cc16, 0.85)
      );
      bubble.position.set(0.46, 0.36, 0.22);
      g.add(sp1, sp2, bubble);
      addFeet(g, 0x4d7c0f);
      break;
    }

    case "sifaci": {
      addChibiBody(g, 0x22c55e, 0xfed7aa, 0x15803d);
      addEyes(g, 0.28, 0.36);

      // Golden floating halo
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.05, 10, 24),
        mat(0xfde047, 0.2, 0.65, 0xfacc15, 0.7)
      );
      halo.position.y = 0.84;
      halo.rotation.x = Math.PI / 2;
      g.add(halo);

      // Healing staff with glowing emerald heart/orb
      const staff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 1.1, 10),
        mat(0xf59e0b, 0.3, 0.55)
      );
      staff.position.set(0.46, -0.06, 0.16);
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 14, 12),
        mat(0x4ade80, 0.15, 0.1, 0x22c55e, 0.95)
      );
      orb.position.set(0.46, 0.54, 0.16);
      g.add(staff, orb);
      break;
    }

    case "davulcu": {
      addChibiBody(g, 0xd97706, 0xfed7aa, 0x78350f);
      addEyes(g, 0.28, 0.36);

      // Red bandana headband
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.39, 0.06, 8, 22),
        mat(0xef4444, 0.5, 0.05)
      );
      band.position.y = 0.44;
      band.rotation.x = Math.PI / 2;
      g.add(band);

      // Big festive war drum in front
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.36, 18),
        mat(0xb91c1c, 0.45, 0.15)
      );
      drum.position.set(0, -0.32, 0.42);
      const drumTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.04, 18),
        mat(0xfef3c7, 0.6, 0.05)
      );
      drumTop.position.set(0, -0.13, 0.42);
      g.add(drum, drumTop);

      // Drumsticks
      const stickGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.4, 8);
      const stickMat = mat(0xfde047, 0.4, 0.1);
      const s1 = new THREE.Mesh(stickGeo, stickMat);
      s1.position.set(-0.24, -0.02, 0.42);
      s1.rotation.z = -0.7;
      const s2 = new THREE.Mesh(stickGeo, stickMat);
      s2.position.set(0.24, -0.02, 0.42);
      s2.rotation.z = 0.7;
      g.add(s1, s2);
      break;
    }

    case "kalkanli_baykus": {
      // Cute round sky-blue armored owl
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 22, 18),
        mat(0x0284c7, 0.45, 0.15)
      );
      body.position.y = -0.04;
      body.scale.set(1.0, 1.15, 0.95);
      g.add(body);

      const chest = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 16, 14),
        mat(0xe0f2fe, 0.55, 0.05)
      );
      chest.position.set(0, -0.12, 0.24);
      g.add(chest);

      // Owl ear tufts
      const tuftGeo = new THREE.ConeGeometry(0.12, 0.28, 8);
      const tuftMat = mat(0x0369a1, 0.45, 0.15);
      const tl = new THREE.Mesh(tuftGeo, tuftMat);
      tl.position.set(-0.26, 0.54, 0.04);
      tl.rotation.z = 0.35;
      const tr = new THREE.Mesh(tuftGeo, tuftMat);
      tr.position.set(0.26, 0.54, 0.04);
      tr.rotation.z = -0.35;
      g.add(tl, tr);

      // Wings
      const wingGeo = new THREE.SphereGeometry(0.22, 12, 10);
      const wl = new THREE.Mesh(wingGeo, tuftMat);
      wl.position.set(-0.48, -0.06, 0);
      wl.scale.set(0.45, 1.2, 0.9);
      const wr = new THREE.Mesh(wingGeo, tuftMat);
      wr.position.set(0.48, -0.06, 0);
      wr.scale.set(0.45, 1.2, 0.9);
      g.add(wl, wr);

      // Golden beak + big owl eyes
      const beak = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.18, 6),
        mat(0xf59e0b, 0.35, 0.2)
      );
      beak.position.set(0, 0.12, 0.48);
      beak.rotation.x = Math.PI / 2;
      g.add(beak);
      addEyes(g, 0.24, 0.42, 0xfde047, true);
      addFeet(g, 0xf59e0b);
      break;
    }

    case "golge_kedi":
    default: {
      // Sleek purple shadow ninja cat assassin
      addChibiBody(g, 0x3b0764, 0x581c87, 0x1e1b4b, 0.2);

      // Cat ears
      const earGeo = new THREE.ConeGeometry(0.14, 0.32, 8);
      const earMat = mat(0x581c87, 0.4, 0.15);
      const el = new THREE.Mesh(earGeo, earMat);
      el.position.set(-0.24, 0.68, 0.02);
      el.rotation.z = 0.22;
      const er = new THREE.Mesh(earGeo, earMat);
      er.position.set(0.24, 0.68, 0.02);
      er.rotation.z = -0.22;
      g.add(el, er);

      // Glowing violet eyes + flowing magenta scarf
      addEyes(g, 0.3, 0.36, 0xe879f9, true);
      const scarf = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.08, 10, 20),
        mat(0xc026d3, 0.4, 0.1)
      );
      scarf.position.y = -0.04;
      scarf.rotation.x = Math.PI / 2;
      g.add(scarf);

      // Twin glowing violet daggers
      const dagGeo = new THREE.ConeGeometry(0.06, 0.42, 6);
      const dagMat = mat(0xe879f9, 0.15, 0.4, 0xa855f7, 0.95);
      const dl = new THREE.Mesh(dagGeo, dagMat);
      dl.position.set(-0.48, -0.14, 0.28);
      dl.rotation.x = Math.PI / 2.2;
      const dr = new THREE.Mesh(dagGeo, dagMat);
      dr.position.set(0.48, -0.14, 0.28);
      dr.rotation.x = Math.PI / 2.2;
      g.add(dl, dr);
      break;
    }
  }

  return g;
}
