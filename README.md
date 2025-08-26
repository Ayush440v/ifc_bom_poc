# IFC → BOM POC (Real IFC Processing)

Professional-grade web application to upload real IFC files, visualize them in 3D, and generate comprehensive Bill of Materials (BOM) with advanced features.

## 🚀 Features

### Real IFC File Processing
- **Native IFC Support**: Uses `web-ifc` library for native IFC file parsing
- **3D Visualization**: Full 3D geometry extraction and rendering with Three.js
- **Property Extraction**: Extracts real properties, quantities, and materials from IFC data

### Enhanced BOM Generation
- **Comprehensive Data**: Type, name, material, dimensions, quantities, and costs
- **Volume & Area Calculations**: Real measurements from IFC geometry
- **Smart Grouping**: Groups similar elements for accurate quantity takeoffs
- **Cost Estimation**: Built-in cost database with realistic pricing

### Interactive Features
- **Click-to-Highlight**: Click BOM rows to highlight 3D elements in orange
- **Real-time Search**: Filter BOM items by type, name, or material
- **Professional Export**: CSV export with complete BOM data including Global IDs
- **Live Statistics**: Shows totals for items, elements, cost, and volume

## 🏗️ Run Locally
```bash
npm install
npm run dev
```
Open http://localhost:5173 in your browser.

## 📋 Usage
1. **Upload IFC File**: Click "Choose File" and select a real IFC file (.ifc)
2. **Wait for Processing**: The app will load geometry and extract BOM data
3. **Explore 3D Model**: Use mouse to orbit, zoom, and pan the 3D view
4. **Review BOM**: Browse the comprehensive BOM table with costs and quantities
5. **Interactive Highlighting**: Click any BOM row to highlight elements in 3D
6. **Search & Filter**: Use the search box to find specific items
7. **Export Data**: Download detailed CSV with all BOM information

## 🔧 Technical Details
- **Dependencies**: 
  - `three@0.144.0` - 3D rendering and visualization
  - `web-ifc@0.0.57` - Native IFC file processing with WebAssembly
- **WASM Loading**: Automatic fallback from CDN to local WASM files
- **Performance**: Optimized for large IFC models with efficient memory management
- **Browser Support**: Modern browsers with WebAssembly support

## 📊 BOM Data Extracted
- **Basic Info**: IFC Type, Name, Global ID
- **Materials**: Extracted from IFC material associations and property sets
- **Dimensions**: Length, width, height from quantity sets
- **Quantities**: Volume (m³), area (m²), count
- **Cost Estimation**: Unit costs and totals based on element types
- **Relationships**: Groups related elements for accurate quantity takeoffs

## 🎯 Use Cases
- **Quantity Surveying**: Professional quantity takeoffs from BIM models
- **Cost Estimation**: Early-stage cost analysis with built-in pricing
- **Material Planning**: Detailed material lists with quantities
- **Quality Assurance**: Visual verification of BOM against 3D model
- **Project Documentation**: Comprehensive reports with visual context
