# Dyeing Unit - Feature Updates

## Latest Update: Edit & Delete Functionality + Configuration Management

### 🎉 New Features

#### 1. Configuration Management
- **New Config Page** accessible from the sidebar
- Manage dropdown options for:
  - Machines (Machine A1, A2, B1, B2, C1 - pre-populated)
  - Customers (ABC Textiles, XYZ Industries, DEF Company, GHI Textiles - pre-populated)
- Add, view, and delete configuration options
- Changes are persisted in the database

**Backend API Endpoints:**
- `GET /api/config` - Get all config options
- `GET /api/config/:type` - Get options by type (machine/customer)
- `POST /api/config` - Create new option
- `PUT /api/config/:id` - Update an option
- `DELETE /api/config/:id` - Soft delete an option

**Database Changes:**
- New table: `config_options`
- Migration: `003_create_config_tables.sql`

#### 2. Edit Entry Functionality
- **Edit button** (pencil icon) on each entry row
- Opens a dialog with pre-filled data
- All fields are editable including:
  - Date, Machine (dropdown), Color, Customer (dropdown)
  - D.C. NO, Weight, Loading Time, Unloading Time
  - Total Hours (auto-calculated), Process, Remarks
- Changes are saved to the database
- Table updates instantly after saving

#### 3. Delete Entry Functionality
- **Delete button** (trash icon) on each entry row
- Confirmation dialog to prevent accidental deletions
- Permanent deletion from the database
- Table updates instantly after deletion

#### 4. Enhanced Create Entry Form
- **Machine field** is now a dropdown (fetches from config)
- **Customer field** is now a dropdown (fetches from config)
- Helpful messages when no options are configured
- Link to Config page to add options

### 📂 Files Added/Modified

#### New Files:
- `dyeing_unit/src/components/EditEntryDialog.tsx` - Edit entry dialog component
- `dyeing_unit/src/components/Config.tsx` - Configuration management page
- `dyeing_unit/src/services/config.ts` - Config API service
- `dyeing_unit_backend/routes/config.js` - Config API routes
- `dyeing_unit_backend/migrations/003_create_config_tables.sql` - Database migration
- `dyeing_unit_backend/scripts/run_single_migration.js` - Helper script for migrations

#### Modified Files:
- `dyeing_unit/src/components/DyeingOverview.tsx` - Added edit/delete buttons and actions column
- `dyeing_unit/src/components/CreateEntryDialog.tsx` - Updated Machine and Customer to dropdowns
- `dyeing_unit/src/components/Sidebar.tsx` - Added Config navigation item
- `dyeing_unit/src/App.tsx` - Added Config route
- `dyeing_unit_backend/index.js` - Mounted config routes

### 🚀 How to Use

#### Configuration Management:
1. Navigate to **Config** page from the sidebar
2. Add machines and customers as needed
3. Options will appear in the Create Entry and Edit Entry forms

#### Editing Entries:
1. In the **Overview** table, locate the entry you want to edit
2. Click the **pencil icon** in the Actions column
3. Modify the fields as needed
4. Click **Save Changes**

#### Deleting Entries:
1. In the **Overview** table, locate the entry you want to delete
2. Click the **trash icon** in the Actions column
3. Confirm the deletion in the dialog
4. Entry will be permanently removed

### 📊 UI Components

- **Actions Column**: New column at the right of the overview table
- **Edit Button**: Pencil icon, opens edit dialog
- **Delete Button**: Trash icon (red), with confirmation
- **Config Page**: Clean interface for managing dropdown options
- **Dropdown Selects**: Replaced text inputs for Machine and Customer fields

### 🔧 Technical Details

**Frontend:**
- React 18 with TypeScript
- shadcn/ui components for consistent UI
- Real-time state management with React hooks
- Optimistic UI updates after edit/delete

**Backend:**
- RESTful API endpoints for CRUD operations
- PostgreSQL database with proper indexing
- Soft delete for config options
- Input validation and error handling

**Database Schema:**
```sql
config_options (
  id SERIAL PRIMARY KEY,
  config_type VARCHAR(50),
  option_value VARCHAR(200),
  is_active BOOLEAN,
  display_order INTEGER,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
)
```

### ✅ Next Steps

If backend is not running, restart it:
```bash
cd /Users/maheshwari/Desktop/project-repo/dyeing_unit_backend
npm run dev
```

Or use the helper script:
```bash
./start.sh
```

The frontend should automatically pick up all changes!

### 📝 Notes

- Machine and Customer dropdowns fetch options from the Config page
- If no options are configured, a helpful message is shown with a link to the Config page
- Delete operation requires confirmation to prevent accidental data loss
- Edit operation auto-calculates Total Hours when Loading/Unloading times change
- All operations provide user feedback via alerts on success/failure


