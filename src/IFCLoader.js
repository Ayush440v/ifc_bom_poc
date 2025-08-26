import * as WebIFC from 'web-ifc';
import { IFCSPACE, IFCOPENINGELEMENT, IFCPRODUCTDEFINITIONSHAPE, IFCRELAGGREGATES, IFCRELCONTAINEDINSPATIALSTRUCTURE, IFCRELDEFINESBYPROPERTIES, IFCRELASSOCIATESMATERIAL, IFCRELDEFINESBYTYPE, IFCPROJECT, IFCBUILDING } from 'web-ifc';
import { Mesh, Color, MeshLambertMaterial, DoubleSide, Matrix4, BufferGeometry, BufferAttribute, Loader, FileLoader } from 'three';
import { mergeBufferGeometries as mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const nullIfcManagerErrorMessage = 'IfcManager is null!';

class IFCModel extends Mesh {

  constructor() {

    super();

    this.isIFCModel = true;
    this.geometry = new BufferGeometry();
    this.material = [];

  }

  setIFCIndex(index) {

    this.ifcIndex = index;

  }

  copy(source) {

    super.copy(source);
    this.ifcIndex = source.ifcIndex;
    this.isIFCModel = source.isIFCModel;
    return this;

  }

}

class IFCManager {

  constructor() {

    this.ifcAPI = new WebIFC.IfcAPI();
    this.models = [];

  }

  async setWasmPath(path) {

    this.ifcAPI.SetWasmPath(path);

  }

  async parse(buffer) {

    const modelId = this.ifcAPI.OpenModel(new Uint8Array(buffer));
    const model = this.loadAllGeometry(modelId);
    const properties = await this.loadAllProperties(modelId);

    const ifcModel = new IFCModel();
    ifcModel.geometry = model.geometry;
    ifcModel.material = model.materials;
    ifcModel.modelID = modelId;
    ifcModel.ifcManager = this;

    this.models[modelId] = {
      model: ifcModel,
      properties: properties,
      types: {},
      jsonData: {}
    };

    return ifcModel;

  }

  loadAllGeometry(modelID) {

    const flatMeshes = this.getFlatMeshes(modelID);
    const mainObject = new Mesh();
    const materials = [];

    for (let i = 0; i < flatMeshes.size(); i++) {

      const placedGeometries = flatMeshes.get(i).placedGeometries;
      
      for (let j = 0; j < placedGeometries.size(); j++) {

        const placedGeometry = placedGeometries.get(j);
        const geometry = this.getPlacedGeometry(modelID, placedGeometry);
        
        const index = materials.findIndex((material) => material.uuid === geometry.color.getHex());
        
        if (index < 0) {
          
          const material = new MeshLambertMaterial({
            color: geometry.color,
            side: DoubleSide,
            transparent: geometry.geometryExpressID.opacity !== 1,
            opacity: geometry.geometryExpressID.opacity
          });

          materials.push(material);

        }

      }

    }

    return {
      geometry: mainObject.geometry,
      materials: materials
    };

  }

  getFlatMeshes(modelID) {

    return this.ifcAPI.LoadAllGeometry(modelID);

  }

  getPlacedGeometry(modelID, placedGeometry) {

    const geometry = this.ifcAPI.GetGeometry(modelID, placedGeometry.geometryExpressID);
    const verts = this.ifcAPI.GetVertexArray(geometry.GetVertexData(), geometry.GetVertexDataSize());
    const indices = this.ifcAPI.GetIndexArray(geometry.GetIndexData(), geometry.GetIndexDataSize());
    const bufferGeometry = this.ifcGeometryToBuffer(placedGeometry.flatTransformation, verts, indices);

    const material = new Color();
    material.setRGB(placedGeometry.color.x, placedGeometry.color.y, placedGeometry.color.z);

    return {
      geometry: bufferGeometry,
      color: material,
      geometryExpressID: placedGeometry
    };

  }

  ifcGeometryToBuffer(matrix, vertexData, indexData) {

    const geometry = new BufferGeometry();
    const posFloats = new Float32Array(vertexData.length / 2);
    const normFloats = new Float32Array(vertexData.length / 2);

    for (let i = 0; i < vertexData.length; i += 6) {

      posFloats[i / 2] = vertexData[i];
      posFloats[i / 2 + 1] = vertexData[i + 1];
      posFloats[i / 2 + 2] = vertexData[i + 2];

      normFloats[i / 2] = vertexData[i + 3];
      normFloats[i / 2 + 1] = vertexData[i + 4];
      normFloats[i / 2 + 2] = vertexData[i + 5];

    }

    geometry.setAttribute('position', new BufferAttribute(posFloats, 3));
    geometry.setAttribute('normal', new BufferAttribute(normFloats, 3));
    geometry.setIndex(new BufferAttribute(indexData, 1));

    const matrix4 = new Matrix4();
    const matrixArray = matrix.elements || matrix;
    matrix4.fromArray(matrixArray);
    geometry.applyMatrix4(matrix4);

    return geometry;

  }

  async loadAllProperties(modelID) {

    const allLines = this.ifcAPI.GetAllLines(modelID);
    const result = {};

    for (let i = 1; i <= allLines.size(); i++) {

      try {

        const itemProperties = this.ifcAPI.GetLine(modelID, i);
        result[itemProperties.expressID] = itemProperties;

      } catch (e) {
        // Some items might not be accessible
      }

    }

    return result;

  }

  async getAllItemsOfType(modelID, type, verbose = false) {

    const items = this.ifcAPI.GetLineIDsWithType(modelID, type);
    const result = [];

    for (let i = 0; i < items.size(); i++) {
      result.push(items.get(i));
    }

    return result;

  }

  async getItemProperties(modelID, elementID, recursive = false) {

    if (!this.models[modelID]) return null;
    return this.models[modelID].properties[elementID] || null;

  }

  async getPropertySets(modelID, elementID, recursive = false) {

    try {
      const element = await this.getItemProperties(modelID, elementID, recursive);
      if (!element) return [];

      const psets = [];
      if (element.IsDefinedBy) {
        const definedBy = Array.isArray(element.IsDefinedBy) ? element.IsDefinedBy : [element.IsDefinedBy];
        
        for (const def of definedBy) {
          const defProps = await this.getItemProperties(modelID, def.value || def);
          if (defProps && defProps.RelatedPropertyDefinition) {
            const psetProps = await this.getItemProperties(modelID, defProps.RelatedPropertyDefinition.value || defProps.RelatedPropertyDefinition);
            if (psetProps) {
              psets.push(psetProps);
            }
          }
        }
      }

      return psets;
    } catch (e) {
      return [];
    }

  }

  close(modelID) {

    this.ifcAPI.CloseModel(modelID);
    delete this.models[modelID];

  }

}

class IFCLoader extends Loader {

  constructor(manager) {

    super(manager);
    this.ifcManager = new IFCManager();

  }

  load(url, onLoad, onProgress, onError) {

    const loader = new FileLoader(this.manager);
    loader.setResponseType('arraybuffer');
    loader.load(url, async (buffer) => {

      try {

        const model = await this.parse(buffer);
        if (onLoad) onLoad(model);

      } catch (e) {

        if (onError) onError(e);
        else console.error(e);

      }

    }, onProgress, onError);

  }

  async parse(buffer) {

    return await this.ifcManager.parse(buffer);

  }

}

export { IFCLoader, IFCManager };