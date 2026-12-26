import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Wrap any route: <ProtectedRoute role="vendor"><VendorDashboard /></ProtectedRoute>
// role omitted = just needs to be logged in (any role)
export default function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return null; // could render a spinner here

  if (!user) {
    // Partners and staff sign in on their own login page; it sends them back to the dashboard.
    if (["vendor", "dr", "admin"].includes((role || "").toLowerCase())) return <Navigate to="/vendor/login" replace />;
    // The state carries the Buy Now item through login
    const redirectParam = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirectParam}`} state={location.state} replace />;
  }

  const userRole = (user?.role || "").toLowerCase();
  const targetRole = (role || "").toLowerCase();

  if (role) {
    const isVendorMatch = targetRole === "vendor" && (userRole === "vendor" || !!user.vendorInfo || !!user.vendorId);
    if (!isVendorMatch && userRole !== targetRole) {
      // logged in, but galat role pe -> redirect to rightful dashboard
      const home =
        userRole === "admin"
          ? "/admin/dashboard"
          : userRole === "dr"
          ? "/dr/dashboard"
          : (userRole === "vendor" || user.vendorInfo || user.vendorId)
          ? "/vendor/dashboard"
          : "/";
      return <Navigate to={home} replace />;
    }
  }

  return children;
}