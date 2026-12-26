import { CloseoutDestination } from "./components/ProjectCloseout/CloseoutNavigation";
import PaymentOrderReport from "./pages/PaymentOrderReport/PaymentOrderReport";
import OrganisationAssessment from "./pages/OrganisationAssessment/OrganisationAssessment";
import Assessment from "./pages/Assessment/Assessment";
import SuccessNotifications from "./components/SuccessNotifications/SuccessNotifications";
import FollowUps from "./pages/FollowUps/FollowUps";
import Risks from "./pages/Risks/Risks";
import Results from "./pages/Results/Results";
import Management from "./pages/Management/Management";
import Travel from "./pages/Travel/Travel";
import TravelSchedule from "./pages/Travel/TravelSchedule";
// Import ReactDOM to render the React app into the DOM
import ReactDOM from "react-dom/client";

// React Router imports to manage client-side routing
import { BrowserRouter, Routes, Route } from "react-router-dom";

// Importing all page components and views used in the routing
import Layout from "./pages/Layout/Layout";
import Login from "./pages/Login/Login";
import Transactions from "./pages/Transactions/Transactions";
import Budgets from "./pages/Budgets/Budgets";
import Project from "./pages/Project/Project";
import PaymentOrders from "./pages/PaymentsOrders/PaymentOrders";
import Signatures from "./pages/Signatures/Signatures";
import Recipients from "./pages/Recipients/Recipients";
import Documents from "./pages/Documents/Documents";
import Statistics from "./pages/Statistics/Statistics";
import RegisterProject from "./pages/RegisterProject/RegisterProject";
import Organizations from "./pages/Organizations/Organizations";
import OperationalGuide from "./pages/OperationalGuide/OperationalGuide";
import About from "./pages/About/About";
import Admin from "./pages/Admin/Admin";
import RequireRole from "./utils/RequireRole";
import NoPage from "./pages/NoPage/NoPage"; // Catch-all for undefined routes (404)

// Import the context provider to share state across all components
import { ProjectProvider } from "./context/ProjectContext";
import { BrandingProvider } from "./context/BrandingContext";
import { AuthProvider } from "./context/AuthContext";
import { applyTheme, getStoredTheme } from "./utils/theme";

import "./styles/global.scss";

applyTheme(getStoredTheme());

// ✅ Main App component: this sets up routing and wraps everything in context
export default function App() {
  return (
    <BrandingProvider>
      <ProjectProvider>
        <BrowserRouter>
          <AuthProvider>
            <SuccessNotifications />
            <Routes>
              {/* Public route: login is outside the main layout */}
              <Route path="/login" element={<Login />} />
              <Route path="/payment-orders/:id/report" element={<PaymentOrderReport />} />

              {/* Main route with Layout wrapper */}
              <Route path="/" element={<Layout />}>
                {/* Default route */}
                <Route index element={<Project />} />

              {/* Other sections/tabs */}
              <Route path="project" element={<CloseoutDestination><Project /></CloseoutDestination>} />
              <Route path="budgets" element={<Budgets />} />
              <Route path="transactions" element={<CloseoutDestination><Transactions /></CloseoutDestination>} />
              <Route path="payments" element={<CloseoutDestination><PaymentOrders /></CloseoutDestination>} />
              <Route path="signatures" element={<Signatures />} />
              <Route path="recipients" element={<Recipients />} />
              <Route path="documents" element={<CloseoutDestination><Documents /></CloseoutDestination>} />
              <Route path="follow-ups" element={<CloseoutDestination><FollowUps /></CloseoutDestination>} />
              <Route path="risks" element={<CloseoutDestination><Risks /></CloseoutDestination>} />
              <Route path="results" element={<Results />} />
              <Route path="findings-lessons" element={<Management />} />
              <Route path="assessment" element={<Assessment />} />
              <Route path="organisation-assessments/:relationshipId" element={<OrganisationAssessment />} />
              <Route path="travel" element={<Travel />} />
              <Route path="travel-schedule" element={<TravelSchedule />} />
              <Route path="statistics" element={<Statistics />} />
              <Route path="organizations" element={<Organizations />} />
                <Route
                  path="register-project"
                  element={
                    <RequireRole roles={["ADMIN", "PROJECT_MANAGER"]}>
                      <RegisterProject />
                    </RequireRole>
                  }
                />

              {/* ✅ Operational Guide */}
              <Route path="operational-guide" element={<OperationalGuide />} />

              {/* ✅ About */}
              <Route path="about" element={<About />} />

              {/* ✅ NEW: Admin placeholder */}
              <Route
                path="admin"
                element={
                  <RequireRole role="ADMIN">
                    <Admin />
                  </RequireRole>
                }
              />

                {/* Catch-all route */}
                <Route path="*" element={<NoPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </ProjectProvider>
    </BrandingProvider>
  );
}

// 🧩 Mount the React app to the DOM
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
