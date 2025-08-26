type BomRow = { 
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

// Mock BOM data for demonstration purposes
export const mockBOMData: BomRow[] = [
  {
    type: 'Wall',
    name: 'External Wall - Brick',
    material: 'Clay Brick',
    count: 12,
    dimensions: 'L:10.00m × H:3.20m × T:0.20m',
    volume: 76.8,
    area: 384.0,
    length: 120.0,
    unitCost: 150,
    totalCost: 1800,
    expressIDs: [101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112]
  },
  {
    type: 'Wall',
    name: 'Internal Wall - Drywall',
    material: 'Gypsum Board',
    count: 8,
    dimensions: 'L:8.00m × H:3.20m × T:0.10m',
    volume: 20.48,
    area: 204.8,
    length: 64.0,
    unitCost: 80,
    totalCost: 640,
    expressIDs: [201, 202, 203, 204, 205, 206, 207, 208]
  },
  {
    type: 'Slab',
    name: 'Floor Slab - Concrete',
    material: 'Reinforced Concrete',
    count: 1,
    dimensions: 'L:15.00m × W:12.00m × T:0.25m',
    volume: 45.0,
    area: 180.0,
    unitCost: 120,
    totalCost: 120,
    expressIDs: [301]
  },
  {
    type: 'Door',
    name: 'Entry Door - Wood',
    material: 'Oak Wood',
    count: 6,
    dimensions: 'W:0.90m × H:2.10m × T:0.05m',
    volume: 0.567,
    area: 11.34,
    unitCost: 300,
    totalCost: 1800,
    expressIDs: [401, 402, 403, 404, 405, 406]
  },
  {
    type: 'Window',
    name: 'Double Glazed Window',
    material: 'Aluminum Frame + Glass',
    count: 10,
    dimensions: 'W:1.20m × H:1.50m',
    area: 18.0,
    unitCost: 250,
    totalCost: 2500,
    expressIDs: [501, 502, 503, 504, 505, 506, 507, 508, 509, 510]
  },
  {
    type: 'Beam',
    name: 'Steel I-Beam',
    material: 'Structural Steel',
    count: 15,
    dimensions: 'L:6.00m × H:0.30m × W:0.15m',
    volume: 4.05,
    length: 90.0,
    unitCost: 200,
    totalCost: 3000,
    expressIDs: [601, 602, 603, 604, 605, 606, 607, 608, 609, 610, 611, 612, 613, 614, 615]
  },
  {
    type: 'Column',
    name: 'Concrete Column',
    material: 'Reinforced Concrete',
    count: 8,
    dimensions: 'W:0.40m × D:0.40m × H:3.20m',
    volume: 4.096,
    unitCost: 180,
    totalCost: 1440,
    expressIDs: [701, 702, 703, 704, 705, 706, 707, 708]
  },
  {
    type: 'Covering',
    name: 'Roof Tiles',
    material: 'Clay Tiles',
    count: 200,
    area: 180.0,
    unitCost: 60,
    totalCost: 12000,
    expressIDs: Array.from({length: 200}, (_, i) => 801 + i)
  }
];