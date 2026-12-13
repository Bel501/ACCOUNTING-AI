import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface NeuralAccountingSceneProps {
  activeLayer?: 'all' | 'ocr' | 'reconcile' | 'rag';
  labels?: {
    fallbackTitle: string;
    fallbackSubtitle: string;
    overlayLeft: string;
    overlayRight: string;
  };
}

const DEFAULT_SCENE_LABELS = {
  fallbackTitle: 'Moteur Multi-Agents Comptable — Tunisie',
  fallbackSubtitle: 'OCR · Rapprochement Bancaire · RAG Multilingue · Contrôle Humain',
  overlayLeft: 'Architecture Multi-Agents · OCR FR / AR / EN',
  overlayRight: 'Précision TND (0,001 DT)',
};

export default function NeuralAccountingScene({
  activeLayer = 'all',
  labels = DEFAULT_SCENE_LABELS,
}: NeuralAccountingSceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef(activeLayer);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    layerRef.current = activeLayer;
  }, [activeLayer]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 420;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x070d1f, 1);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d1f);
    scene.fog = new THREE.FogExp2(0x070d1f, 0.065);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 0.65, 6.2);
    camera.lookAt(0, 0, 0);

    // Three-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1e0, 1.8);
    keyLight.position.set(4.5, 5.5, 4.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8b5cf6, 1.4);
    rimLight.position.set(-4.5, -2.5, -3.5);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Primary Silhouette: Faceted Metallic Neural Core
    const coreGeo = new THREE.IcosahedronGeometry(0.92, 1);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e3a8a,
      metalness: 0.85,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.45,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    rootGroup.add(coreMesh);

    const wireGeo = new THREE.IcosahedronGeometry(1.06, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    rootGroup.add(wireMesh);

    // 2. Secondary Read: 3 Precision Ledger Rings
    const ringGeoA = new THREE.TorusGeometry(1.75, 0.028, 16, 96);
    const ringMatA = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      metalness: 0.9,
      roughness: 0.2,
      emissive: 0x2563eb,
      emissiveIntensity: 0.35,
    });
    const ringA = new THREE.Mesh(ringGeoA, ringMatA);
    ringA.rotation.x = Math.PI * 0.36;
    ringA.rotation.y = Math.PI * 0.12;
    rootGroup.add(ringA);

    const ringGeoB = new THREE.TorusGeometry(2.25, 0.02, 16, 96);
    const ringMatB = new THREE.MeshStandardMaterial({
      color: 0x8b5cf6,
      metalness: 0.88,
      roughness: 0.28,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.3,
    });
    const ringB = new THREE.Mesh(ringGeoB, ringMatB);
    ringB.rotation.x = -Math.PI * 0.28;
    ringB.rotation.z = Math.PI * 0.2;
    rootGroup.add(ringB);

    // 3. Accent Detail: Instanced Neural Nodes & Synaptic Filaments
    const nodeCount = 36;
    const nodePositions: THREE.Vector3[] = [];
    for (let i = 0; i < nodeCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / nodeCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 1.95 + (i % 3) * 0.28;
      nodePositions.push(
        new THREE.Vector3(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.sin(phi) * Math.sin(theta),
          r * Math.cos(phi)
        )
      );
    }

    const nodeGeo = new THREE.SphereGeometry(0.055, 14, 14);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.3,
      roughness: 0.2,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
    });
    const nodesInstanced = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    const nodeColor = new THREE.Color();
    for (let i = 0; i < nodeCount; i++) {
      dummy.position.copy(nodePositions[i]);
      const scale = i % 4 === 0 ? 1.35 : 0.9;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      nodesInstanced.setMatrixAt(i, dummy.matrix);
      nodeColor.setHex(i % 2 === 0 ? 0x38bdf8 : 0xa78bfa);
      nodesInstanced.setColorAt(i, nodeColor);
    }
    nodesInstanced.instanceMatrix.needsUpdate = true;
    if (nodesInstanced.instanceColor) nodesInstanced.instanceColor.needsUpdate = true;
    nodesInstanced.computeBoundingSphere();
    rootGroup.add(nodesInstanced);

    const lineCoords: number[] = [];
    for (let i = 0; i < nodePositions.length; i++) {
      for (let j = i + 1; j < nodePositions.length; j++) {
        if (nodePositions[i].distanceTo(nodePositions[j]) < 1.55) {
          lineCoords.push(
            nodePositions[i].x,
            nodePositions[i].y,
            nodePositions[i].z,
            nodePositions[j].x,
            nodePositions[j].y,
            nodePositions[j].z
          );
        }
      }
    }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(lineCoords, 3));
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x6366f1,
      transparent: true,
      opacity: 0.32,
    });
    const synapses = new THREE.LineSegments(lineGeo, lineMat);
    rootGroup.add(synapses);

    // 4. Composite Floating Document Plates (Invoice / Ledger / Balance)
    const plateGroup = new THREE.Group();
    const plateGeo = new THREE.BoxGeometry(0.56, 0.72, 0.03);
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.45,
      roughness: 0.55,
    });
    const stripGeo = new THREE.BoxGeometry(0.36, 0.04, 0.04);
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.7,
      roughness: 0.2,
    });

    const plateAngles = [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3];
    const plates: THREE.Group[] = [];
    for (let i = 0; i < plateAngles.length; i++) {
      const p = new THREE.Group();
      const body = new THREE.Mesh(plateGeo, plateMat);
      const bar1 = new THREE.Mesh(stripGeo, stripMat);
      bar1.position.set(0, 0.16, 0.01);
      const bar2 = new THREE.Mesh(stripGeo, stripMat);
      bar2.scale.x = 0.7;
      bar2.position.set(-0.05, 0.04, 0.01);
      p.add(body, bar1, bar2);

      const angle = plateAngles[i];
      p.position.set(Math.cos(angle) * 2.45, Math.sin(angle * 2) * 0.35, Math.sin(angle) * 1.15);
      p.lookAt(0, 0, 0);
      plates.push(p);
      plateGroup.add(p);
    }
    rootGroup.add(plateGroup);

    // Ground contact shadow disc
    const shadowGeo = new THREE.CircleGeometry(2.6, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x020617,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -2.35;
    scene.add(shadowDisc);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let pointerTargetX = 0;
    let pointerTargetY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerTargetX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.4;
      pointerTargetY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.25;
    };
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let elapsed = 0;
    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      if (!prefersReducedMotion) {
        rootGroup.rotation.y += dt * 0.24;
        const damp = 1 - Math.exp(-4 * dt);
        rootGroup.rotation.x += (pointerTargetY - rootGroup.rotation.x) * damp;
        rootGroup.position.x += (pointerTargetX * 0.45 - rootGroup.position.x) * damp;
        coreMesh.rotation.x -= dt * 0.18;
        wireMesh.rotation.y += dt * 0.14;
        ringA.rotation.z += dt * 0.22;
        ringB.rotation.y -= dt * 0.18;
        plateGroup.rotation.y -= dt * 0.12;
        for (let i = 0; i < plates.length; i++) {
          plates[i].position.y = Math.sin(elapsed * 1.1 + i * 2.1) * 0.28;
        }
      }

      const mode = layerRef.current;
      coreMat.emissive.setHex(
        mode === 'ocr' ? 0x0284c7 : mode === 'reconcile' ? 0x7c3aed : mode === 'rag' ? 0x2563eb : 0x1d4ed8
      );

      renderer.render(scene, camera);

      if (prefersReducedMotion) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      coreGeo.dispose();
      coreMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      ringGeoA.dispose();
      ringMatA.dispose();
      ringGeoB.dispose();
      ringMatB.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      plateGeo.dispose();
      plateMat.dispose();
      stripGeo.dispose();
      stripMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      data-testid="neural-3d-viewport"
      className="neural-dark-preserve relative h-[400px] lg:h-[460px] w-full overflow-hidden rounded-2xl border border-slate-700/40 bg-[#070d1f]"
    >
      {webglUnavailable ? (
        <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center">
          <div className="h-24 w-24 rounded-full border border-blue-500/40 bg-blue-600/15" />
          <p className="mt-4 text-sm font-medium text-slate-200">
            {labels.fallbackTitle}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {labels.fallbackSubtitle}
          </p>
        </div>
      ) : (
        <div ref={mountRef} className="h-full w-full" />
      )}

      <div className="pointer-events-none absolute inset-x-4 bottom-4 flex items-center justify-between rounded-xl border border-slate-700/50 bg-[#070d1f]/92 px-4 py-2.5 text-xs text-slate-300">
        <span>{labels.overlayLeft}</span>
        <span className="font-mono-tabular text-sky-300">{labels.overlayRight}</span>
      </div>
    </div>
  );
}
