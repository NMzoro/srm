import App from "../App";
import { createBrowserRouter } from "react-router-dom";
import KenitraMap from "../KenitraMap";
import Clients from "../Clients";
import AI from "../AI";
import MainLayouts from "../layouts/MainLayouts";
import Dashboard from "../Dashboard";
import HolidayCalendar from "../HolidayCalendar";
import Login from "../components/Login";

export const router = createBrowserRouter([
  {
    path: "/admin",
    element: <MainLayouts />,
    children: [
      {
        path:'dashboard',
        element: <Dashboard />,
      },
      {
        path: "clients",
        element: <Clients />,
      },
      {
        path: "ai",
        element: <AI />,
      },
      {
        path: "maps",
        element: <KenitraMap />,
      },
      {
        path:'calendar',
        element: <HolidayCalendar/>
      },
      
    ],

  },
      {
      path:'/sso/login',
      element: <Login />
    },
]);