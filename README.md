# Dyeing Unit - Overview Management System

A modern React application for managing and tracking dyeing unit operations.

## Features

- 📊 Overview table displaying all dyeing operations
- ➕ Create new entries with detailed information
- 🎨 Clean, modern UI with Tailwind CSS
- 📱 Responsive design
- 🚀 Built with Vite for fast development

## Getting Started

### Prerequisites

- Node.js (v18 or higher)
- npm or yarn

### Installation

1. Install dependencies:
```bash
npm install
```

2. Start the development server:
```bash
npm run dev
```

3. Open your browser and navigate to `http://localhost:5173`

## Usage

- Click the **"Create Entry"** button to add a new dyeing operation record
- Fill in all the required fields:
  - Date
  - Machine
  - Color
  - Customer
  - D.C. NO
  - Weight
  - Loading Time
  - Unloading Time
  - Total Hours
  - Process
  - Remarks (optional)
- View all entries in the overview table

## Tech Stack

- **React 18** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **shadcn/ui** - UI components
- **Radix UI** - Accessible primitives
- **Lucide React** - Icons

## Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint

## Project Structure

```
dyeing_unit/
├── src/
│   ├── components/
│   │   ├── ui/              # Reusable UI components
│   │   ├── CreateEntryDialog.tsx
│   │   └── DyeingOverview.tsx
│   ├── lib/
│   │   └── utils.ts         # Utility functions
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── public/
├── index.html
└── package.json
```

## License

MIT


