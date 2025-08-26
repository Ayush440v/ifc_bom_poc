import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as WebIFC from 'web-ifc';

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
  globalId?: string;
};

const container = document.getElementById('viewer') as HTMLDivElement;
const interactionHelp = document.getElementById('interaction-help') as HTMLElement;
const closeHelpBtn = document.getElementById('close-help') as HTMLElement;
const showHelpBtn = document.getElementById('show-help') as HTMLElement;
const fileInput = document.getElementById('file') as HTMLInputElement;
const sampleFilesSelect = document.getElementById('sampleFiles') as HTMLSelectElement;
const downloadBtn = document.getElementById('downloadCsv') as HTMLButtonElement;
const fitBtn = document.getElementById('fitView') as HTMLButtonElement;
const clearBtn = document.getElementById('clearHighlight') as HTMLButtonElement;
const searchInput = document.getElementById('search') as HTMLInputElement;
const statsDiv = document.getElementById('stats') as HTMLDivElement;
const bomDiv = document.getElementById('bom') as HTMLDivElement;

// Three.js scene setup
const renderer = new THREE.WebGLRenderer({ 
  antialias: true, 
  alpha: false,
  powerPreference: "high-performance"
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf4f6f8);
scene.fog = new THREE.Fog(0xf4f6f8, 100, 1000);

const camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.1, 2000);
camera.position.set(8, 6, 10);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.05;
controls.minDistance = 0.5;
controls.maxDistance = 500;

const grid = new THREE.GridHelper(50, 50, 0x888888, 0xcccccc);
scene.add(grid);

const axes = new THREE.AxesHelper(2);
axes.position.y = 0.01;
scene.add(axes);

// Enhanced lighting setup
const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
directionalLight.position.set(10, 20, 10);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.width = 2048;
directionalLight.shadow.mapSize.height = 2048;
directionalLight.shadow.camera.near = 0.1;
directionalLight.shadow.camera.far = 100;
directionalLight.shadow.camera.left = -50;
directionalLight.shadow.camera.right = 50;
directionalLight.shadow.camera.top = 50;
directionalLight.shadow.camera.bottom = -50;
scene.add(directionalLight);

const hemisphereLight = new THREE.HemisphereLight(0x87CEEB, 0x654321, 0.3);
scene.add(hemisphereLight);

// IFC processing variables
let ifcAPI: WebIFC.IfcAPI;
let currentModel: THREE.Group | null = null;
let currentModelID: number | null = null;
let currentBOM: BomRow[] = [];
const meshMap = new Map<number, THREE.Mesh>();
const originalMaterials = new Map<number, THREE.Material>();
let highlightedMaterial: THREE.MeshLambertMaterial | null = null;

// IFC Categories for BOM extraction
const IFC_CATEGORIES = [
  WebIFC.IFCWALL,
  WebIFC.IFCWALLSTANDARDCASE,
  WebIFC.IFCSLAB,
  WebIFC.IFCDOOR,
  WebIFC.IFCWINDOW,
  WebIFC.IFCBEAM,
  WebIFC.IFCCOLUMN,
  WebIFC.IFCPLATE,
  WebIFC.IFCMEMBER,
  WebIFC.IFCCOVERING,
  WebIFC.IFCFURNISHINGELEMENT,
  WebIFC.IFCELEMENTASSEMBLY,
  WebIFC.IFCFLOWTERMINAL,
  WebIFC.IFCBUILDINGELEMENTPROXY
];

// Initialize web-ifc
async function initializeIFC() {
  try {
    ifcAPI = new WebIFC.IfcAPI();
    
    // Try multiple WASM paths
    const wasmPaths = [
      'https://cdn.jsdelivr.net/npm/web-ifc@0.0.57/',
      '/node_modules/web-ifc/',
      './public/wasm/',
      '/public/wasm/'
    ];
    
    let initialized = false;
    for (const wasmPath of wasmPaths) {
      try {
        console.log(`Trying WASM path: ${wasmPath}`);
        ifcAPI.SetWasmPath(wasmPath);
        await ifcAPI.Init();
        console.log(`IFC API initialized successfully from: ${wasmPath}`);
        initialized = true;
        break;
      } catch (e) {
        console.warn(`WASM path ${wasmPath} failed:`, e);
      }
    }
    
    if (!initialized) {
      throw new Error('Could not initialize IFC API from any WASM path');
    }
    
    // Update UI to show ready state
    bomDiv.innerHTML = '<div class="loading">Ready! Select an IFC file to load...</div>';
    
  } catch (error) {
    console.error('Failed to initialize IFC API:', error);
    bomDiv.innerHTML = '<div class="loading" style="color: #dc2626;">Failed to initialize IFC API. Please refresh the page or check console for details.</div>';
  }
}

// Initialize on page load
initializeIFC().catch(console.error);

// Interaction help functionality
let helpVisible = true;

// Auto-hide help after 5 seconds
setTimeout(() => {
  if (helpVisible) {
    hideHelp();
  }
}, 5000);

closeHelpBtn.addEventListener('click', () => {
  hideHelp();
});

showHelpBtn.addEventListener('click', () => {
  showHelp();
});

function hideHelp() {
  helpVisible = false;
  interactionHelp.classList.add('hidden');
  showHelpBtn.classList.remove('hidden');
}

function showHelp() {
  helpVisible = true;
  interactionHelp.classList.remove('hidden');
  showHelpBtn.classList.add('hidden');
}

// Event handlers
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  if (!file || !ifcAPI) return;
  
  if (!file.name.toLowerCase().endsWith('.ifc')) {
    alert('Please select a valid IFC file');
    return;
  }
  
  reset();
  await loadIFCFile(file);
});

sampleFilesSelect.addEventListener('change', async () => {
  const samplePath = sampleFilesSelect.value;
  if (!samplePath || !ifcAPI) return;
  
  try {
    bomDiv.innerHTML = '<div class="loading">Loading sample IFC file...</div>';
    
    console.log(`Loading sample file: ${samplePath}`);
    const response = await fetch(samplePath);
    if (!response.ok) {
      throw new Error(`Failed to load sample file: ${response.statusText}`);
    }
    
    const arrayBuffer = await response.arrayBuffer();
    const blob = new Blob([arrayBuffer], { type: 'application/octet-stream' });
    const file = new File([blob], samplePath.split('/').pop() || 'sample.ifc', { 
      type: 'application/octet-stream' 
    });
    
    reset();
    await loadIFCFile(file);
    
    // Reset the select to default
    sampleFilesSelect.value = '';
    
  } catch (error) {
    console.error('Error loading sample file:', error);
    bomDiv.innerHTML = `<div class="loading" style="color: #dc2626;">Error loading sample file: ${error.message}</div>`;
  }
});

fitBtn.addEventListener('click', () => {
  if (currentModel) fitToObject(currentModel);
});

clearBtn.addEventListener('click', () => {
  // Clear all loaded data and reset to initial state
  clearLoadedModel();
});

downloadBtn.addEventListener('click', () => {
  const csv = toCSV(currentBOM);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bom_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

searchInput.addEventListener('input', () => {
  filterBOM(searchInput.value.toLowerCase());
});

// Load and process IFC file
async function loadIFCFile(file: File) {
  try {
    console.log('Starting IFC file load process...');
    console.log('File details:', {
      name: file.name,
      size: file.size,
      type: file.type
    });
    
    bomDiv.innerHTML = '<div class="loading">Loading IFC file...</div>';
    
    // Read file as array buffer
    console.log('Reading file as array buffer...');
    const arrayBuffer = await file.arrayBuffer();
    const data = new Uint8Array(arrayBuffer);
    console.log('File read successfully, data length:', data.length);
    
    // Open IFC model
    console.log('Opening IFC model...');
    currentModelID = ifcAPI.OpenModel(data);
    console.log('IFC model opened with ID:', currentModelID);
    
    bomDiv.innerHTML = '<div class="loading">Processing geometry...</div>';
    
    // Create 3D geometry from IFC
    console.log('Creating 3D geometry...');
    const geometry = await createGeometryFromIFC(currentModelID);
    currentModel = geometry;
    
    console.log('Adding geometry to scene...');
    scene.add(currentModel);
    console.log('Geometry added to scene successfully');
    
    bomDiv.innerHTML = '<div class="loading">Extracting BOM data...</div>';
    
    // Extract BOM data
    console.log('Extracting BOM data...');
    currentBOM = await extractBOMFromIFC(currentModelID);
    console.log('BOM extracted, items count:', currentBOM.length);
    
    renderBOM(currentBOM);
    
    // Enable buttons and fit view
    fitBtn.disabled = false;
    downloadBtn.disabled = false;
    clearBtn.disabled = false;
    
    console.log('Fitting view to model...');
    fitToObject(currentModel);
    console.log('IFC file loading complete!');
    
  } catch (error) {
    console.error('Error loading IFC file:', error);
    console.error('Error details:', error.message);
    console.error('Stack trace:', error.stack);
    bomDiv.innerHTML = `<div class="loading" style="color: #dc2626;">Error loading IFC file: ${error.message}</div>`;
  }
}

// Create 3D geometry from IFC model
async function createGeometryFromIFC(modelID: number): Promise<THREE.Group> {
  const group = new THREE.Group();
  
  try {
    console.log('Starting geometry creation for model ID:', modelID);
    
    // Try the streamlined approach first - iterate through specific IFC types
    let totalMeshesCreated = 0;
    const processedItems = new Set<number>();
    
    // Process each IFC category to create geometry
    for (const ifcType of IFC_CATEGORIES) {
      try {
        console.log(`Processing IFC type: ${ifcType}`);
        
        const elements = ifcAPI.GetLineIDsWithType(modelID, ifcType);
        console.log(`Found ${elements.size()} elements of type ${ifcType}`);
        
        for (let i = 0; i < elements.size(); i++) {
          const elementID = elements.get(i);
          
          if (processedItems.has(elementID)) {
            continue; // Skip already processed items
          }
          processedItems.add(elementID);
          
          try {
            // Try to get geometry for this element
            const geometry = ifcAPI.GetFlatMesh(modelID, elementID);
            
            if (!geometry) {
              console.log(`No geometry available for element ${elementID}`);
              continue;
            }
            
            console.log(`Processing element ${elementID}, geometry found`);
            
            // Get vertex data
            const geometries = geometry.geometries;
            if (!geometries || geometries.size() === 0) {
              console.log(`No geometries in flat mesh for element ${elementID}`);
              continue;
            }
            
            for (let j = 0; j < geometries.size(); j++) {
              const placedGeometry = geometries.get(j);
              
              try {
                const geom = ifcAPI.GetGeometry(modelID, placedGeometry.geometryExpressID);
                
                const verts = ifcAPI.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
                const indices = ifcAPI.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
                
                if (verts.length === 0 || indices.length === 0) {
                  continue;
                }
                
                // Create Three.js geometry
                const bufferGeometry = new THREE.BufferGeometry();
                
                // Process vertex data
                const vertexCount = verts.length / 6;
                const positions = new Float32Array(vertexCount * 3);
                const normals = new Float32Array(vertexCount * 3);
                
                for (let k = 0; k < vertexCount; k++) {
                  const vertexIndex = k * 6;
                  const positionIndex = k * 3;
                  
                  positions[positionIndex] = verts[vertexIndex];
                  positions[positionIndex + 1] = verts[vertexIndex + 1];
                  positions[positionIndex + 2] = verts[vertexIndex + 2];
                  
                  normals[positionIndex] = verts[vertexIndex + 3];
                  normals[positionIndex + 1] = verts[vertexIndex + 4];
                  normals[positionIndex + 2] = verts[vertexIndex + 5];
                }
                
                bufferGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
                bufferGeometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
                bufferGeometry.setIndex(new THREE.BufferAttribute(indices, 1));
                
                // Apply transformation matrix
                const matrix = new THREE.Matrix4();
                matrix.fromArray(placedGeometry.flatTransformation);
                bufferGeometry.applyMatrix4(matrix);
                
                // Create material with color - use default if color is invalid
                let color = new THREE.Color(0.8, 0.8, 0.8); // Default gray
                
                if (placedGeometry.color) {
                  const r = Math.max(0, Math.min(1, placedGeometry.color.x));
                  const g = Math.max(0, Math.min(1, placedGeometry.color.y));
                  const b = Math.max(0, Math.min(1, placedGeometry.color.z));
                  
                  // Only use the color if it's not black (0,0,0)
                  if (r > 0 || g > 0 || b > 0) {
                    color = new THREE.Color(r, g, b);
                  }
                }
                
                const material = new THREE.MeshLambertMaterial({
                  color: color,
                  side: THREE.DoubleSide
                });
                
                // Create mesh
                const mesh = new THREE.Mesh(bufferGeometry, material);
                (mesh as any).expressID = elementID;
                
                meshMap.set(elementID, mesh);
                group.add(mesh);
                totalMeshesCreated++;
                
                console.log(`✓ Created mesh for element ${elementID}, total: ${totalMeshesCreated}`);
                
              } catch (geomError) {
                console.error(`Error processing geometry for element ${elementID}:`, geomError);
              }
            }
            
          } catch (elemError) {
            console.log(`Could not get geometry for element ${elementID}:`, elemError.message);
          }
        }
        
      } catch (typeError) {
        console.log(`No elements found for type ${ifcType}`);
      }
    }
    
    // Fallback: Try the LoadAllGeometry approach if no meshes were created
    if (totalMeshesCreated === 0) {
      console.log('No geometry created with element-based approach, trying LoadAllGeometry...');
      
      try {
        const flatMeshes = ifcAPI.LoadAllGeometry(modelID);
        console.log(`LoadAllGeometry returned ${flatMeshes.size()} flat meshes`);
        
        for (let i = 0; i < flatMeshes.size(); i++) {
          const flatMesh = flatMeshes.get(i);
          
          const placedGeometries = (flatMesh as any).placedGeometries;
          if (!placedGeometries) continue;
          
          for (let j = 0; j < placedGeometries.size(); j++) {
            const placedGeometry = placedGeometries.get(j);
            
            try {
              const geometry = ifcAPI.GetGeometry(modelID, placedGeometry.geometryExpressID);
              const verts = ifcAPI.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize());
              const indices = ifcAPI.GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize());
              
              if (verts.length === 0 || indices.length === 0) continue;
              
              const bufferGeometry = new THREE.BufferGeometry();
              const vertexCount = verts.length / 6;
              const positions = new Float32Array(vertexCount * 3);
              const normals = new Float32Array(vertexCount * 3);
              
              for (let k = 0; k < vertexCount; k++) {
                const vertexIndex = k * 6;
                const positionIndex = k * 3;
                
                positions[positionIndex] = verts[vertexIndex];
                positions[positionIndex + 1] = verts[vertexIndex + 1];
                positions[positionIndex + 2] = verts[vertexIndex + 2];
                
                normals[positionIndex] = verts[vertexIndex + 3];
                normals[positionIndex + 1] = verts[vertexIndex + 4];
                normals[positionIndex + 2] = verts[vertexIndex + 5];
              }
              
              bufferGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
              bufferGeometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
              bufferGeometry.setIndex(new THREE.BufferAttribute(indices, 1));
              
              const matrix = new THREE.Matrix4();
              matrix.fromArray(placedGeometry.flatTransformation);
              bufferGeometry.applyMatrix4(matrix);
              
              const color = new THREE.Color(0.7, 0.7, 0.7);
              const material = new THREE.MeshLambertMaterial({
                color: color,
                side: THREE.DoubleSide
              });
              
              const mesh = new THREE.Mesh(bufferGeometry, material);
              group.add(mesh);
              totalMeshesCreated++;
              
            } catch (error) {
              console.error('Error in fallback geometry processing:', error);
            }
          }
        }
      } catch (fallbackError) {
        console.error('Fallback LoadAllGeometry also failed:', fallbackError);
      }
    }
    
    console.log(`Geometry creation complete: ${totalMeshesCreated} meshes created`);
    
    if (group.children.length > 0) {
      const boundingBox = new THREE.Box3().setFromObject(group);
      console.log('Overall model bounding box:', boundingBox);
    } else {
      console.warn('No meshes were created - IFC file may not contain renderable geometry');
    }
    
  } catch (error) {
    console.error('Error creating geometry:', error);
  }
  
  return group;
}

// Extract BOM data from IFC model
async function extractBOMFromIFC(modelID: number): Promise<BomRow[]> {
  const bomItems: Record<string, BomRow> = {};
  
  try {
    for (const ifcType of IFC_CATEGORIES) {
      try {
        const elements = ifcAPI.GetLineIDsWithType(modelID, ifcType);
        
        for (let i = 0; i < elements.size(); i++) {
          const elementID = elements.get(i);
          
          try {
            const element = ifcAPI.GetLine(modelID, elementID);
            const typeName = element.constructor.name.replace('Ifc', '');
            
            // Get basic properties
            const name = element.Name?.value || element.Name || 'Unnamed';
            const globalId = element.GlobalId?.value || element.GlobalId;
            
            // Extract additional properties
            const material = await extractMaterialFromElement(modelID, elementID);
            const dimensions = await extractDimensionsFromElement(modelID, elementID);
            const unitCost = getEstimatedCost(typeName);
            
            // Create unique key for grouping similar items
            const key = `${typeName}::${name}::${material || ''}`;
            
            if (!bomItems[key]) {
              bomItems[key] = {
                type: typeName,
                name: name,
                material: material || '',
                count: 0,
                dimensions: dimensions?.description,
                volume: dimensions?.volume || 0,
                area: dimensions?.area || 0,
                length: dimensions?.length || 0,
                unitCost: unitCost,
                totalCost: 0,
                expressIDs: [],
                globalId: globalId
              };
            }
            
            bomItems[key].count += 1;
            bomItems[key].expressIDs.push(elementID);
            
            // Accumulate quantities
            if (dimensions?.volume) {
              bomItems[key].volume = (bomItems[key].volume || 0) + dimensions.volume;
            }
            if (dimensions?.area) {
              bomItems[key].area = (bomItems[key].area || 0) + dimensions.area;
            }
            if (dimensions?.length) {
              bomItems[key].length = (bomItems[key].length || 0) + dimensions.length;
            }
            
          } catch (elementError) {
            console.warn(`Error processing element ${elementID}:`, elementError);
          }
        }
        
      } catch (typeError) {
        console.warn(`No elements found for type ${ifcType}:`, typeError);
      }
    }
    
    // Calculate total costs
    Object.values(bomItems).forEach(item => {
      if (item.unitCost) {
        item.totalCost = item.unitCost * item.count;
      }
    });
    
  } catch (error) {
    console.error('Error extracting BOM:', error);
  }
  
  return Object.values(bomItems).sort((a, b) => (a.type + a.name).localeCompare(b.type + b.name));
}

// Extract material information from element
async function extractMaterialFromElement(modelID: number, elementID: number): Promise<string | undefined> {
  try {
    console.log(`Extracting material for element ${elementID}`);
    
    // First, try to get material through IFCRELASSOCIATESMATERIAL relationships
    const materialRels = ifcAPI.GetLineIDsWithType(modelID, WebIFC.IFCRELASSOCIATESMATERIAL);
    
    for (let i = 0; i < materialRels.size(); i++) {
      try {
        const relID = materialRels.get(i);
        const rel = ifcAPI.GetLine(modelID, relID);
        
        // Check if this relation includes our element
        const relatedObjects = Array.isArray(rel.RelatedObjects) ? rel.RelatedObjects : [rel.RelatedObjects];
        const isRelated = relatedObjects.some(obj => {
          const objID = obj.value || obj;
          return objID === elementID;
        });
        
        if (isRelated && rel.RelatingMaterial) {
          const materialID = rel.RelatingMaterial.value || rel.RelatingMaterial;
          const materialObj = ifcAPI.GetLine(modelID, materialID);
          
          // Handle different material types
          if (materialObj.constructor.name === 'IfcMaterial') {
            const materialName = materialObj.Name?.value || materialObj.Name;
            console.log(`Found material via IFCRELASSOCIATESMATERIAL: ${materialName}`);
            return materialName;
          } else if (materialObj.constructor.name === 'IfcMaterialLayerSet') {
            // Get the first layer's material
            if (materialObj.MaterialLayers && materialObj.MaterialLayers.length > 0) {
              const firstLayer = ifcAPI.GetLine(modelID, materialObj.MaterialLayers[0].value || materialObj.MaterialLayers[0]);
              if (firstLayer.Material) {
                const material = ifcAPI.GetLine(modelID, firstLayer.Material.value || firstLayer.Material);
                const materialName = material.Name?.value || material.Name;
                console.log(`Found material via MaterialLayerSet: ${materialName}`);
                return materialName;
              }
            }
          } else if (materialObj.constructor.name === 'IfcMaterialLayerSetUsage') {
            // Get material from layer set usage
            if (materialObj.ForLayerSet) {
              const layerSet = ifcAPI.GetLine(modelID, materialObj.ForLayerSet.value || materialObj.ForLayerSet);
              if (layerSet.MaterialLayers && layerSet.MaterialLayers.length > 0) {
                const firstLayer = ifcAPI.GetLine(modelID, layerSet.MaterialLayers[0].value || layerSet.MaterialLayers[0]);
                if (firstLayer.Material) {
                  const material = ifcAPI.GetLine(modelID, firstLayer.Material.value || firstLayer.Material);
                  const materialName = material.Name?.value || material.Name;
                  console.log(`Found material via MaterialLayerSetUsage: ${materialName}`);
                  return materialName;
                }
              }
            }
          }
        }
      } catch (e) {
        // Continue to next relationship
      }
    }
    
    // Fallback: Try to get material from property sets
    const element = ifcAPI.GetLine(modelID, elementID);
    if (element.IsDefinedBy) {
      const definitions = Array.isArray(element.IsDefinedBy) ? element.IsDefinedBy : [element.IsDefinedBy];
      
      for (const def of definitions) {
        try {
          const definition = ifcAPI.GetLine(modelID, def.value || def);
          if (definition.RelatedPropertyDefinition) {
            const propDef = ifcAPI.GetLine(modelID, definition.RelatedPropertyDefinition.value || definition.RelatedPropertyDefinition);
            
            if (propDef.HasProperties) {
              const properties = Array.isArray(propDef.HasProperties) ? propDef.HasProperties : [propDef.HasProperties];
              
              for (const prop of properties) {
                const property = ifcAPI.GetLine(modelID, prop.value || prop);
                const propName = (property.Name?.value || property.Name || '').toLowerCase();
                
                if (propName.includes('material') || propName.includes('finish')) {
                  const materialName = property.NominalValue?.value || property.NominalValue;
                  if (typeof materialName === 'string' && materialName.trim()) {
                    console.log(`Found material via properties: ${materialName}`);
                    return materialName;
                  }
                }
              }
            }
          }
        } catch (e) {
          // Continue to next definition
        }
      }
    }
    
    console.log(`No material found for element ${elementID}`);
    return undefined;
    
  } catch (error) {
    console.error(`Error extracting material for element ${elementID}:`, error);
    return undefined;
  }
}

// Extract dimensions from element
async function extractDimensionsFromElement(modelID: number, elementID: number): Promise<{
  description?: string;
  volume?: number;
  area?: number;
  length?: number;
} | undefined> {
  try {
    console.log(`Extracting dimensions for element ${elementID}`);
    const element = ifcAPI.GetLine(modelID, elementID);
    const dimensions: any = {};
    
    // Try to get quantities from property sets and element quantities
    if (element.IsDefinedBy) {
      const definitions = Array.isArray(element.IsDefinedBy) ? element.IsDefinedBy : [element.IsDefinedBy];
      
      for (const def of definitions) {
        try {
          const definition = ifcAPI.GetLine(modelID, def.value || def);
          if (definition.RelatedPropertyDefinition) {
            const propDef = ifcAPI.GetLine(modelID, definition.RelatedPropertyDefinition.value || definition.RelatedPropertyDefinition);
            
            // Check if it's an element quantity set (IFCELEMENTQUANTITY)
            if (propDef.constructor.name === 'IfcElementQuantity') {
              console.log(`Found IfcElementQuantity for element ${elementID}`);
              if (propDef.Quantities) {
                const quantities = Array.isArray(propDef.Quantities) ? propDef.Quantities : [propDef.Quantities];
                
                for (const qty of quantities) {
                  const quantity = ifcAPI.GetLine(modelID, qty.value || qty);
                  const qtyName = (quantity.Name?.value || quantity.Name || '').toLowerCase();
                  
                  // Handle different quantity types
                  if (quantity.constructor.name === 'IfcQuantityLength') {
                    const value = quantity.LengthValue?.value || quantity.LengthValue;
                    if (value) {
                      if (qtyName.includes('length')) dimensions.length = value;
                      else if (qtyName.includes('width')) dimensions.width = value;
                      else if (qtyName.includes('height') || qtyName.includes('depth')) dimensions.height = value;
                      console.log(`Found length quantity: ${qtyName} = ${value}`);
                    }
                  } else if (quantity.constructor.name === 'IfcQuantityArea') {
                    const value = quantity.AreaValue?.value || quantity.AreaValue;
                    if (value) {
                      dimensions.area = value;
                      console.log(`Found area quantity: ${qtyName} = ${value}`);
                    }
                  } else if (quantity.constructor.name === 'IfcQuantityVolume') {
                    const value = quantity.VolumeValue?.value || quantity.VolumeValue;
                    if (value) {
                      dimensions.volume = value;
                      console.log(`Found volume quantity: ${qtyName} = ${value}`);
                    }
                  } else if (quantity.constructor.name === 'IfcQuantityCount') {
                    const value = quantity.CountValue?.value || quantity.CountValue;
                    if (value) {
                      dimensions.count = value;
                      console.log(`Found count quantity: ${qtyName} = ${value}`);
                    }
                  }
                }
              }
            } else if (propDef.constructor.name === 'IfcPropertySet') {
              // Check regular property sets for dimensional information
              console.log(`Found IfcPropertySet for element ${elementID}`);
              if (propDef.HasProperties) {
                const properties = Array.isArray(propDef.HasProperties) ? propDef.HasProperties : [propDef.HasProperties];
                
                for (const prop of properties) {
                  const property = ifcAPI.GetLine(modelID, prop.value || prop);
                  const propName = (property.Name?.value || property.Name || '').toLowerCase();
                  
                  if (property.constructor.name === 'IfcPropertySingleValue') {
                    const propValue = property.NominalValue?.value || property.NominalValue;
                    
                    if (typeof propValue === 'number') {
                      if (propName.includes('volume')) {
                        dimensions.volume = propValue;
                        console.log(`Found volume property: ${propName} = ${propValue}`);
                      } else if (propName.includes('area')) {
                        dimensions.area = propValue;
                        console.log(`Found area property: ${propName} = ${propValue}`);
                      } else if (propName.includes('length')) {
                        dimensions.length = propValue;
                        console.log(`Found length property: ${propName} = ${propValue}`);
                      } else if (propName.includes('width')) {
                        dimensions.width = propValue;
                        console.log(`Found width property: ${propName} = ${propValue}`);
                      } else if (propName.includes('height') || propName.includes('depth')) {
                        dimensions.height = propValue;
                        console.log(`Found height property: ${propName} = ${propValue}`);
                      } else if (propName.includes('perimeter')) {
                        dimensions.perimeter = propValue;
                        console.log(`Found perimeter property: ${propName} = ${propValue}`);
                      }
                    }
                  }
                }
              }
            }
          }
        } catch (e) {
          console.log(`Error processing definition for element ${elementID}:`, e.message);
        }
      }
    }
    
    // Calculate volume from dimensions if not directly available
    if (!dimensions.volume && dimensions.length && dimensions.width && dimensions.height) {
      dimensions.volume = dimensions.length * dimensions.width * dimensions.height;
      console.log(`Calculated volume: ${dimensions.volume}`);
    }
    
    // Calculate area from dimensions if not directly available
    if (!dimensions.area && dimensions.length && dimensions.width) {
      dimensions.area = dimensions.length * dimensions.width;
      console.log(`Calculated area: ${dimensions.area}`);
    }
    
    // Create description from available dimensions
    const parts = [];
    if (dimensions.length) parts.push(`L:${dimensions.length.toFixed(2)}m`);
    if (dimensions.width) parts.push(`W:${dimensions.width.toFixed(2)}m`);
    if (dimensions.height) parts.push(`H:${dimensions.height.toFixed(2)}m`);
    
    const result = {
      description: parts.length > 0 ? parts.join(' × ') : undefined,
      volume: dimensions.volume,
      area: dimensions.area,
      length: dimensions.length
    };
    
    console.log(`Dimensions result for element ${elementID}:`, result);
    return result;
    
  } catch (error) {
    console.error(`Error extracting dimensions for element ${elementID}:`, error);
    return undefined;
  }
}

// Get estimated cost based on element type
function getEstimatedCost(typeName: string): number | undefined {
  const costMap: Record<string, number> = {
    'Wall': 150,
    'WallStandardCase': 150,
    'Slab': 120,
    'Door': 300,
    'Window': 250,
    'Beam': 200,
    'Column': 180,
    'Plate': 100,
    'Member': 80,
    'Covering': 60,
    'FurnishingElement': 400,
    'FlowTerminal': 500,
    'BuildingElementProxy': 100
  };
  
  return costMap[typeName];
}

// Render BOM table
function renderBOM(rows: BomRow[]) {
  const total = rows.reduce((acc, r) => acc + r.count, 0);
  const totalCost = rows.reduce((acc, r) => acc + (r.totalCost || 0), 0);
  const totalVolume = rows.reduce((acc, r) => acc + (r.volume || 0), 0);
  const totalArea = rows.reduce((acc, r) => acc + (r.area || 0), 0);
  
  // Update stats with enhanced formatting
  const uniqueTypes = new Set(rows.map(r => r.type)).size;
  const statsItems = [
    { value: rows.length.toLocaleString(), label: 'Unique Items' },
    { value: total.toLocaleString(), label: 'Total Elements' },
    { value: uniqueTypes.toString(), label: 'Types' }
  ];
  
  if (totalCost > 0) {
    statsItems.push({ value: `$${totalCost.toLocaleString()}`, label: 'Est. Cost' });
  }
  
  if (totalVolume > 0) {
    statsItems.push({ value: `${totalVolume.toFixed(1)}m³`, label: 'Volume' });
  }
  
  if (totalArea > 0) {
    statsItems.push({ value: `${totalArea.toFixed(1)}m²`, label: 'Area' });
  }
  
  statsDiv.innerHTML = `
    <div class="stats-title">Project Statistics</div>
    <div class="stats-grid">
      ${statsItems.map(item => `
        <div class="stat-item">
          <span class="stat-value">${item.value}</span>
          <div class="stat-label">${item.label}</div>
        </div>
      `).join('')}
    </div>
  `;
  
  const table = document.createElement('table');
  table.innerHTML = `
    <thead>
      <tr>
        <th>Type</th>
        <th>Name</th>
        <th>Material</th>
        <th>Qty</th>
        <th>Unit Cost</th>
        <th>Total Cost</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map((r, index) => `
        <tr class="bom-row" data-index="${index}" data-express-ids="${r.expressIDs.join(',')}" 
            data-search-text="${(r.type + ' ' + r.name + ' ' + (r.material || '')).toLowerCase()}">
          <td>
            <div style="font-weight: 500; color: #374151;">
              ${escapeHTML(r.type.replace(/^Ifc/, ''))}
            </div>
          </td>
          <td>
            <div style="font-weight: 500; color: #111827;">
              ${escapeHTML(r.name)}
            </div>
            ${r.globalId ? `<small style="color: #64748b;">ID: ${escapeHTML(r.globalId.substring(0, 8))}...</small>` : ''}
          </td>
          <td>
            <div style="color: #475569;">
              ${escapeHTML(r.material || '-')}
            </div>
          </td>
          <td>
            <span style="background: #f1f5f9; color: #475569; padding: 2px 8px; border-radius: 12px; font-weight: 500; font-size: 11px;">
              ${r.count}
            </span>
          </td>
          <td style="color: #059669; font-weight: 500;">
            <input type="number" 
                   class="unit-cost-input" 
                   value="${r.unitCost || ''}" 
                   placeholder="0"
                   data-index="${index}"
                   min="0" 
                   step="0.01"
                   style="width: 100px; padding: 4px 8px; border: 1px solid #d1d5db; border-radius: 4px; text-align: right; font-size: 12px; background: white; max-width: 100%;">
          </td>
          <td class="total-cost-cell" style="color: #dc2626; font-weight: 600;" data-index="${index}">
            <span class="total-cost-value">${r.totalCost ? `$${r.totalCost.toLocaleString()}` : '-'}</span>
          </td>
        </tr>
      `).join('')}
    </tbody>
    <tfoot>
      <tr style="background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);">
        <td style="font-weight: 700; color: #374151; font-size: 13px;">📊</td>
        <td style="font-weight: 700; color: #374151; font-size: 13px;">TOTALS</td>
        <td></td>
        <td>
          <span style="background: #3b82f6; color: white; padding: 3px 10px; border-radius: 12px; font-weight: 700; font-size: 12px;">
            ${total.toLocaleString()}
          </span>
        </td>
        <td></td>
        <td id="grand-total-cell" style="color: #dc2626; font-weight: 700; font-size: 14px;">
          <span id="grand-total-value">${totalCost > 0 ? `$${totalCost.toLocaleString()}` : '-'}</span>
        </td>
      </tr>
    </tfoot>
  `;
  
  bomDiv.replaceChildren(table);
  
  // Add click handlers for row highlighting
  table.querySelectorAll('.bom-row').forEach(row => {
    row.addEventListener('click', (e) => {
      // Don't highlight if clicking on input field
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      
      highlightElements(row.getAttribute('data-express-ids')?.split(',').map(Number) || []);
      table.querySelectorAll('.bom-row').forEach(r => r.classList.remove('selected'));
      row.classList.add('selected');
      clearBtn.disabled = false;
    });
  });
  
  // Add event handlers for unit cost inputs
  table.querySelectorAll('.unit-cost-input').forEach(input => {
    input.addEventListener('input', (e) => {
      const target = e.target as HTMLInputElement;
      const index = parseInt(target.dataset.index || '0');
      updateItemCost(index, parseFloat(target.value) || 0);
    });
  });
}

// Update item cost and recalculate totals
function updateItemCost(index: number, newUnitCost: number) {
  if (index >= 0 && index < currentBOM.length) {
    currentBOM[index].unitCost = newUnitCost;
    currentBOM[index].totalCost = newUnitCost * currentBOM[index].count;
    
    // Update the total cost display for this item
    const totalCostCell = document.querySelector(`.total-cost-cell[data-index="${index}"] .total-cost-value`);
    if (totalCostCell) {
      const totalCost = currentBOM[index].totalCost;
      totalCostCell.textContent = totalCost && totalCost > 0 ? `$${totalCost.toLocaleString()}` : '-';
    }
    
    // Update grand total
    updateGrandTotal();
    
    // Update stats to reflect new estimated cost
    updateProjectStats();
  }
}

// Update the grand total in the footer
function updateGrandTotal() {
  const grandTotal = currentBOM.reduce((acc, item) => acc + (item.totalCost || 0), 0);
  const grandTotalElement = document.getElementById('grand-total-value');
  if (grandTotalElement) {
    grandTotalElement.textContent = grandTotal > 0 ? `$${grandTotal.toLocaleString()}` : '-';
  }
}

// Update project statistics
function updateProjectStats() {
  const total = currentBOM.reduce((acc, r) => acc + r.count, 0);
  const totalCost = currentBOM.reduce((acc, r) => acc + (r.totalCost || 0), 0);
  const totalVolume = currentBOM.reduce((acc, r) => acc + (r.volume || 0), 0);
  const totalArea = currentBOM.reduce((acc, r) => acc + (r.area || 0), 0);
  
  const uniqueTypes = new Set(currentBOM.map(r => r.type)).size;
  const statsItems = [
    { value: currentBOM.length.toLocaleString(), label: 'Unique Items' },
    { value: total.toLocaleString(), label: 'Total Elements' },
    { value: uniqueTypes.toString(), label: 'Types' }
  ];
  
  if (totalCost > 0) {
    statsItems.push({ value: `$${totalCost.toLocaleString()}`, label: 'Est. Cost' });
  }
  
  if (totalVolume > 0) {
    statsItems.push({ value: `${totalVolume.toFixed(1)}m³`, label: 'Volume' });
  }
  
  if (totalArea > 0) {
    statsItems.push({ value: `${totalArea.toFixed(1)}m²`, label: 'Area' });
  }
  
  statsDiv.innerHTML = `
    <div class="stats-title">Project Statistics</div>
    <div class="stats-grid">
      ${statsItems.map(item => `
        <div class="stat-item">
          <span class="stat-value">${item.value}</span>
          <div class="stat-label">${item.label}</div>
        </div>
      `).join('')}
    </div>
  `;
}

// Filter BOM table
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
  
  if (searchTerm && visibleCount !== rows.length) {
    searchInput.placeholder = `Found ${visibleCount} of ${rows.length} items`;
  } else {
    searchInput.placeholder = 'Search BOM items...';
  }
}

// Highlight elements in 3D view
function highlightElements(expressIDs: number[]) {
  resetHighlights();
  
  if (!currentModel) return;
  
  highlightedMaterial = new THREE.MeshLambertMaterial({ 
    color: 0xff6b35, 
    transparent: true, 
    opacity: 0.8 
  });
  
  let highlightedCount = 0;
  expressIDs.forEach(id => {
    const mesh = meshMap.get(id);
    if (mesh) {
      originalMaterials.set(id, mesh.material as THREE.Material);
      mesh.material = highlightedMaterial;
      highlightedCount++;
    } else {
      console.warn(`No mesh found for expressID ${id}`);
    }
  });
  
  console.log(`Highlighted ${highlightedCount} of ${expressIDs.length} elements`);
}

// Reset highlights
function resetHighlights() {
  originalMaterials.forEach((material, id) => {
    const mesh = meshMap.get(id);
    if (mesh) {
      mesh.material = material;
    }
  });
  originalMaterials.clear();
  
  if (highlightedMaterial) {
    highlightedMaterial.dispose();
    highlightedMaterial = null;
  }
}

// Export to CSV
function toCSV(rows: BomRow[]): string {
  const header = ['Type', 'Name', 'Material', 'Dimensions', 'Qty', 'Volume (m³)', 'Area (m²)', 'Unit Cost', 'Total Cost', 'Global ID'];
  const body = rows.map(r => [
    r.type, 
    r.name, 
    r.material || '', 
    r.dimensions || '',
    String(r.count),
    r.volume ? r.volume.toFixed(3) : '',
    r.area ? r.area.toFixed(2) : '',
    r.unitCost ? r.unitCost.toString() : '',
    r.totalCost ? r.totalCost.toString() : '',
    r.globalId || ''
  ]);
  const esc = (s: string) => `"${(s || '').replace(/"/g, '""')}"`;
  return [header, ...body].map(cols => cols.map(esc).join(',')).join('\n');
}

// Utility functions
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
  bomDiv.innerHTML = '<div class="loading">Initializing IFC API...</div>';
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
  
  if (currentModelID !== null && ifcAPI) {
    ifcAPI.CloseModel(currentModelID);
    currentModelID = null;
  }
  
  meshMap.clear();
  fitBtn.disabled = true;
  downloadBtn.disabled = true;
  clearBtn.disabled = true;
}

function clearLoadedModel() {
  resetHighlights();
  
  // Clear BOM and stats
  bomDiv.innerHTML = '<div class="loading">Ready! Select an IFC file to load...</div>';
  statsDiv.innerHTML = '';
  searchInput.value = '';
  searchInput.placeholder = 'Search BOM items...';
  currentBOM = [];
  
  // Remove 3D model from scene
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
  
  // Close IFC model
  if (currentModelID !== null && ifcAPI) {
    ifcAPI.CloseModel(currentModelID);
    currentModelID = null;
  }
  
  // Clear file inputs
  fileInput.value = '';
  sampleFilesSelect.value = '';
  
  // Clear mesh map
  meshMap.clear();
  originalMaterials.clear();
  
  // Disable buttons
  fitBtn.disabled = true;
  downloadBtn.disabled = true;
  clearBtn.disabled = true;
  
  console.log('Model cleared - application reset to initial state');
}

// Initialize
reset();