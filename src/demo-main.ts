import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mockBOMData } from './demo-data.js';

export type BomRow = { 
  type: string; 
  name: string; 
  material?: string; 
  count: number;
  dimensions?: string;
  volume?: number;
  area?: number;
  length?: number;
  unitCost?: number;
  totalCost?: number;
  expressIDs: number[];
};

const container = document.getElementById('viewer') as HTMLDivElement;
const fileInput = document.getElementById('file') as HTMLInputElement;
const downloadBtn = document.getElementById('downloadCsv') as HTMLButtonElement;
const fitBtn = document.getElementById('fitView') as HTMLButtonElement;
const clearBtn = document.getElementById('clearHighlight') as HTMLButtonElement;
const searchInput = document.getElementById('search') as HTMLInputElement;
const statsDiv = document.getElementById('stats') as HTMLDivElement;
const bomDiv = document.getElementById('bom') as HTMLDivElement;

// Three.js scene setup
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(container.clientWidth, container.clientHeight);
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf4f6f8);

const camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 1000);
camera.position.set(8, 6, 10);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const grid = new THREE.GridHelper(50, 50);
scene.add(grid);

const axes = new THREE.AxesHelper(2);
axes.position.y = 0.01;
scene.add(axes);

const light = new THREE.DirectionalLight(0xffffff, 1);
light.position.set(10, 10, 10);
scene.add(light);
scene.add(new THREE.AmbientLight(0xffffff, 0.6));

// Demo building model
let currentModel: THREE.Group | null = null;
let currentBOM: BomRow[] = [];
const meshMap = new Map<number, THREE.Mesh>();

function createDemoBuilding() {
  const building = new THREE.Group();
  
  // Create visual representations for each BOM item
  mockBOMData.forEach((item, index) => {
    item.expressIDs.forEach((id, subIndex) => {
      let geometry: THREE.BufferGeometry;
      let material: THREE.Material;
      
      switch (item.type) {
        case 'Wall':
          geometry = new THREE.BoxGeometry(
            item.material?.includes('External') ? 0.2 : 0.1,
            3.2,
            item.material?.includes('External') ? 10 : 8
          );
          material = new THREE.MeshLambertMaterial({ 
            color: item.material?.includes('External') ? 0x8B4513 : 0xDDDDDD 
          });
          break;
        case 'Slab':
          geometry = new THREE.BoxGeometry(15, 0.25, 12);
          material = new THREE.MeshLambertMaterial({ color: 0x888888 });
          break;
        case 'Door':
          geometry = new THREE.BoxGeometry(0.05, 2.1, 0.9);
          material = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
          break;
        case 'Window':
          geometry = new THREE.BoxGeometry(0.05, 1.5, 1.2);
          material = new THREE.MeshLambertMaterial({ color: 0x87CEEB, transparent: true, opacity: 0.7 });
          break;
        case 'Beam':
          geometry = new THREE.BoxGeometry(6, 0.3, 0.15);
          material = new THREE.MeshLambertMaterial({ color: 0x666666 });
          break;
        case 'Column':
          geometry = new THREE.BoxGeometry(0.4, 3.2, 0.4);
          material = new THREE.MeshLambertMaterial({ color: 0x999999 });
          break;
        case 'Covering':
          geometry = new THREE.BoxGeometry(0.9, 0.05, 0.9);
          material = new THREE.MeshLambertMaterial({ color: 0xCD853F });
          break;
        default:
          geometry = new THREE.BoxGeometry(1, 1, 1);
          material = new THREE.MeshLambertMaterial({ color: 0x777777 });
      }
      
      const mesh = new THREE.Mesh(geometry, material);
      
      // Position meshes to create a simple building layout
      switch (item.type) {
        case 'Wall':
          if (item.material?.includes('External')) {
            // External walls
            const angle = (subIndex / item.expressIDs.length) * Math.PI * 2;
            mesh.position.set(
              Math.cos(angle) * 6,
              1.6,
              Math.sin(angle) * 5
            );
            mesh.rotation.y = angle;
          } else {
            // Internal walls
            mesh.position.set(
              (subIndex % 2) * 4 - 2,
              1.6,
              (Math.floor(subIndex / 2) % 2) * 3 - 1.5
            );
            if (subIndex % 2 === 1) mesh.rotation.y = Math.PI / 2;
          }
          break;
        case 'Slab':
          mesh.position.set(0, 0, 0);
          break;
        case 'Door':
          mesh.position.set(
            Math.cos(subIndex * Math.PI / 3) * 6.2,
            1.05,
            Math.sin(subIndex * Math.PI / 3) * 5.2
          );
          mesh.rotation.y = subIndex * Math.PI / 3;
          break;
        case 'Window':
          mesh.position.set(
            Math.cos(subIndex * Math.PI / 5) * 6.1,
            2,
            Math.sin(subIndex * Math.PI / 5) * 5.1
          );
          mesh.rotation.y = subIndex * Math.PI / 5;
          break;
        case 'Beam':
          mesh.position.set(
            (subIndex % 5) * 3 - 6,
            3.5,
            (Math.floor(subIndex / 5) % 3) * 4 - 4
          );
          break;
        case 'Column':
          mesh.position.set(
            (subIndex % 4) * 4 - 6,
            1.6,
            (Math.floor(subIndex / 4) % 2) * 8 - 4
          );
          break;
        case 'Covering':
          mesh.position.set(
            (subIndex % 20) * 0.9 - 9,
            4,
            (Math.floor(subIndex / 20) % 10) * 0.9 - 4.5
          );
          break;
      }
      
      (mesh as any).expressID = id;
      meshMap.set(id, mesh);
      building.add(mesh);
    });
  });
  
  return building;
}

// Event handlers
fileInput.addEventListener('change', () => {
  // Show demo data when file is selected (regardless of actual file)
  loadDemoData();
});

fitBtn.addEventListener('click', () => {
  if (currentModel) fitToObject(currentModel);
});

clearBtn.addEventListener('click', () => {
  resetHighlights();
  document.querySelectorAll('.bom-row.selected').forEach(row => row.classList.remove('selected'));
});

downloadBtn.addEventListener('click', () => {
  const csv = toCSV(currentBOM);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'bom.csv';
  a.click();
  URL.revokeObjectURL(url);
});

searchInput.addEventListener('input', () => {
  filterBOM(searchInput.value.toLowerCase());
});

function loadDemoData() {
  reset();
  
  // Create and add the demo building
  currentModel = createDemoBuilding();
  scene.add(currentModel);
  
  // Load the BOM data
  currentBOM = mockBOMData;
  renderBOM(currentBOM);
  
  // Enable buttons
  fitBtn.disabled = false;
  downloadBtn.disabled = false;
  
  // Fit to view
  fitToObject(currentModel);
}

function renderBOM(rows: BomRow[]) {
  const total = rows.reduce((acc, r) => acc + r.count, 0);
  const totalCost = rows.reduce((acc, r) => acc + (r.totalCost || 0), 0);
  const totalVolume = rows.reduce((acc, r) => acc + (r.volume || 0), 0);
  
  // Update stats
  const uniqueTypes = new Set(rows.map(r => r.type)).size;
  statsDiv.innerHTML = `
    <strong>${rows.length}</strong> unique items • 
    <strong>${total}</strong> total elements • 
    <strong>${uniqueTypes}</strong> types
    ${totalCost > 0 ? ` • Est. cost: <strong>$${totalCost.toLocaleString()}</strong>` : ''}
    ${totalVolume > 0 ? ` • Volume: <strong>${totalVolume.toFixed(2)}m³</strong>` : ''}
  `;
  
  const table = document.createElement('table');
  table.innerHTML = `
    <thead>
      <tr>
        <th>Type</th>
        <th>Name</th>
        <th>Material</th>
        <th>Dimensions</th>
        <th>Qty</th>
        <th>Unit Cost</th>
        <th>Total Cost</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map((r, index) => `
        <tr class="bom-row" data-index="${index}" data-express-ids="${r.expressIDs.join(',')}" 
            data-search-text="${(r.type + ' ' + r.name + ' ' + (r.material || '')).toLowerCase()}">
          <td>${escapeHTML(r.type)}</td>
          <td>${escapeHTML(r.name)}</td>
          <td>${escapeHTML(r.material || '-')}</td>
          <td>
            ${r.dimensions ? escapeHTML(r.dimensions) : ''}
            ${r.volume ? `<br><small>Vol: ${r.volume.toFixed(3)}m³</small>` : ''}
            ${r.area ? `<br><small>Area: ${r.area.toFixed(2)}m²</small>` : ''}
          </td>
          <td>${r.count}</td>
          <td>${r.unitCost ? `$${r.unitCost.toLocaleString()}` : '-'}</td>
          <td>${r.totalCost ? `$${r.totalCost.toLocaleString()}` : '-'}</td>
        </tr>
      `).join('')}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4"><strong>Total</strong></td>
        <td><strong>${total}</strong></td>
        <td></td>
        <td><strong>${totalCost > 0 ? `$${totalCost.toLocaleString()}` : '-'}</strong></td>
      </tr>
    </tfoot>
  `;
  
  bomDiv.replaceChildren(table);
  
  // Add click handlers for row highlighting
  table.querySelectorAll('.bom-row').forEach(row => {
    row.addEventListener('click', () => {
      highlightElements(row.getAttribute('data-express-ids')?.split(',').map(Number) || []);
      // Update row selection styling
      table.querySelectorAll('.bom-row').forEach(r => r.classList.remove('selected'));
      row.classList.add('selected');
      clearBtn.disabled = false;
    });
  });
}

function filterBOM(searchTerm: string) {
  const rows = document.querySelectorAll('.bom-row');
  let visibleCount = 0;
  
  rows.forEach(row => {
    const searchText = row.getAttribute('data-search-text') || '';
    if (searchText.includes(searchTerm)) {
      (row as HTMLElement).style.display = '';
      visibleCount++;
    } else {
      (row as HTMLElement).style.display = 'none';
    }
  });
  
  // Update visible count in search placeholder
  if (searchTerm && visibleCount !== rows.length) {
    searchInput.placeholder = `Found ${visibleCount} of ${rows.length} items`;
  } else {
    searchInput.placeholder = 'Search BOM items...';
  }
}

let highlightedMaterial: THREE.MeshLambertMaterial | null = null;
const originalMaterials = new Map<number, THREE.Material>();

function highlightElements(expressIDs: number[]) {
  resetHighlights();
  
  if (!currentModel) return;
  
  // Create highlight material
  highlightedMaterial = new THREE.MeshLambertMaterial({ 
    color: 0xff6b35, 
    transparent: true, 
    opacity: 0.8 
  });
  
  // Highlight meshes
  expressIDs.forEach(id => {
    const mesh = meshMap.get(id);
    if (mesh) {
      originalMaterials.set(id, mesh.material as THREE.Material);
      mesh.material = highlightedMaterial;
    }
  });
}

function resetHighlights() {
  // Restore original materials
  originalMaterials.forEach((material, id) => {
    const mesh = meshMap.get(id);
    if (mesh) {
      mesh.material = material;
    }
  });
  originalMaterials.clear();
  
  // Dispose highlight material
  if (highlightedMaterial) {
    highlightedMaterial.dispose();
    highlightedMaterial = null;
  }
}

function toCSV(rows: BomRow[]): string {
  const header = ['Type', 'Name', 'Material', 'Dimensions', 'Qty', 'Volume (m³)', 'Area (m²)', 'Unit Cost', 'Total Cost'];
  const body = rows.map(r => [
    r.type, 
    r.name, 
    r.material || '', 
    r.dimensions || '',
    String(r.count),
    r.volume ? r.volume.toFixed(3) : '',
    r.area ? r.area.toFixed(2) : '',
    r.unitCost ? r.unitCost.toString() : '',
    r.totalCost ? r.totalCost.toString() : ''
  ]);
  const esc = (s: string) => `"${(s || '').replace(/"/g, '""')}"`;
  return [header, ...body].map(cols => cols.map(esc).join(',')).join('\n');
}

function escapeHTML(s: string) {
  return s.replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  }[m] as string));
}

function fitToObject(obj: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = new THREE.Vector3(); box.getSize(size);
  const center = new THREE.Vector3(); box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z);
  const fov = camera.fov * (Math.PI / 180);
  let cameraZ = Math.abs(maxDim / (2 * Math.tan(fov / 2)));
  cameraZ *= 1.5;

  camera.position.set(center.x + cameraZ, center.y + cameraZ * 0.6, center.z + cameraZ);
  camera.lookAt(center);
  controls.target.copy(center);
  controls.update();
}

function onResize() {
  const w = container.clientWidth;
  const h = container.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', onResize);

function loop() {
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();

function reset() {
  resetHighlights();
  bomDiv.innerHTML = '<div class="loading">Click "Choose File" to load demo data...</div>';
  statsDiv.innerHTML = '';
  searchInput.value = '';
  searchInput.placeholder = 'Search BOM items...';
  currentBOM = [];
  
  if (currentModel) {
    scene.remove(currentModel);
    currentModel.traverse(obj => {
      if ((obj as any).geometry) (obj as any).geometry.dispose();
      if ((obj as any).material) {
        const mat = (obj as any).material;
        if (Array.isArray(mat)) mat.forEach((m: any) => m.dispose());
        else mat.dispose();
      }
    });
    currentModel = null;
  }
  
  meshMap.clear();
  fitBtn.disabled = true;
  downloadBtn.disabled = true;
  clearBtn.disabled = true;
}

// Initialize
reset();