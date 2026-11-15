import * as THREE from 'three';

export const ProceduralTextures = {
  createArenaFloorTexture(maxAnisotropy = 4): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#141920';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 4800; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 18 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 8})`;
      ctx.fillRect(x, y, 2, 2);
    }

    ctx.save();
    ctx.translate(256, 256);

    ctx.strokeStyle = 'rgba(88, 252, 236, 0.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 86, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(88, 252, 236, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 62, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 216, 77, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.strokeStyle = 'rgba(88, 252, 236, 0.22)';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 62, Math.sin(a) * 62);
      ctx.lineTo(Math.cos(a) * 86, Math.sin(a) * 86);
      ctx.stroke();
    }

    ctx.restore();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  },

  createContactShadowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  },

  createReptileSkinTexture(
    baseColor: string,
    darkStripeColor: string,
    highlightColor: string,
    maxAnisotropy = 4,
  ): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    // 虎斑／爬蟲背部條紋漸層
    for (let y = 0; y < size; y += 22) {
      const grad = ctx.createLinearGradient(0, y, size, y + 14);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(0.3, darkStripeColor);
      grad.addColorStop(0.55, 'transparent');
      grad.addColorStop(0.8, darkStripeColor);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, size, 12 + (y % 5));
    }

    // 交錯爬蟲鱗片網格
    const stepX = 12;
    const stepY = 10;
    for (let row = 0; row * stepY < size + stepY; row++) {
      const offsetX = (row % 2) * (stepX * 0.5);
      for (let col = -1; col * stepX < size + stepX; col++) {
        const cx = col * stepX + offsetX + (Math.random() - 0.5) * 1.5;
        const cy = row * stepY + (Math.random() - 0.5) * 1.5;
        const r = 4.2 + Math.random() * 1.3;

        ctx.globalAlpha = 0.35;
        ctx.fillStyle = darkStripeColor;
        ctx.beginPath();
        ctx.arc(cx, cy + 1, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.25 + Math.random() * 0.18;
        ctx.fillStyle = highlightColor;
        ctx.beginPath();
        ctx.arc(cx, cy - 0.5, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  },

  createReptileBumpTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#383838';
    ctx.fillRect(0, 0, size, size);

    const stepX = 12;
    const stepY = 10;
    for (let row = 0; row * stepY < size + stepY; row++) {
      const offsetX = (row % 2) * (stepX * 0.5);
      for (let col = -1; col * stepX < size + stepX; col++) {
        const cx = col * stepX + offsetX;
        const cy = row * stepY;
        const r = 4.8;
        const grad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, r);
        grad.addColorStop(0, '#f2f2f2');
        grad.addColorStop(0.65, '#999999');
        grad.addColorStop(1, '#202020');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createFurTexture(
    baseColor: string,
    streakColor: string,
    tipColor: string,
    maxAnisotropy = 4,
  ): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1800; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 10 + Math.random() * 18;
      ctx.strokeStyle = i % 3 === 0 ? tipColor : streakColor;
      ctx.globalAlpha = 0.25 + Math.random() * 0.3;
      ctx.lineWidth = 1.2 + Math.random() * 1.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 4, y + len);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  },

  createChitinTexture(
    baseColor: string,
    ridgeColor: string,
    highlightColor: string,
    maxAnisotropy = 4,
  ): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 28) {
      const grad = ctx.createLinearGradient(0, y, 0, y + 28);
      grad.addColorStop(0, ridgeColor);
      grad.addColorStop(0.25, highlightColor);
      grad.addColorStop(0.6, baseColor);
      grad.addColorStop(1, ridgeColor);
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, size, 28);
    }

    for (let i = 0; i < 420; i++) {
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = i % 2 === 0 ? highlightColor : ridgeColor;
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 1.5 + Math.random() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  },

  createDemonSkinTexture(
    baseColor: string,
    veinColor: string,
    scarColor: string,
    maxAnisotropy = 4,
  ): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);

    // 肌理暗紋
    for (let i = 0; i < 650; i++) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = i % 2 === 0 ? '#050307' : scarColor;
      ctx.fillRect(Math.random() * size, Math.random() * size, 6 + Math.random() * 14, 3);
    }

    // 發光魔紋血管
    ctx.lineCap = 'round';
    for (let v = 0; v < 26; v++) {
      let vx = Math.random() * size;
      let vy = Math.random() * size;
      ctx.strokeStyle = veinColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.5 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 5; s++) {
        vx += (Math.random() - 0.5) * 38;
        vy += (Math.random() - 0.5) * 38;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  },
};
