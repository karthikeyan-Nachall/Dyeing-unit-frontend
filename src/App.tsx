import { BrowserRouter, Routes, Route } from "react-router-dom"
import { Layout } from "./components/Layout"
import { DyeingOverview } from "./components/DyeingOverview"
import { Dashboard } from "./components/Dashboard"
import { Config } from "./components/Config"
import "./App.css"

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<DyeingOverview />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="config" element={<Config />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App

