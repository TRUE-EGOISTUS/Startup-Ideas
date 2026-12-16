import { lazy } from "react";
import { createBrowserRouter } from "react-router-dom";
import { MainLayout } from "./layout/MainLayout";
import { RequireAdmin, RequireAuth, RequireRole } from "./components/RouteGuards";

const HomePage = lazy(() => import("./pages/Home").then((module) => ({ default: module.HomePage })));
const LoginPage = lazy(() => import("./pages/Login").then((module) => ({ default: module.LoginPage })));
const RegisterPage = lazy(() => import("./pages/Register").then((module) => ({ default: module.RegisterPage })));
const VerifyEmailPage = lazy(() => import("./pages/VerifyEmail").then((module) => ({ default: module.VerifyEmailPage })));
const TasksPage = lazy(() => import("./pages/Tasks").then((module) => ({ default: module.TasksPage })));
const TasksCreatePage = lazy(() => import("./pages/TasksCreate").then((module) => ({ default: module.TasksCreatePage })));
const TaskDetailPage = lazy(() => import("./pages/TaskDetail").then((module) => ({ default: module.TaskDetailPage })));
const TaskChatPage = lazy(() => import("./pages/TaskChat").then((module) => ({ default: module.TaskChatPage })));
const IdeasPage = lazy(() => import("./pages/Ideas").then((module) => ({ default: module.IdeasPage })));
const IdeasCreatePage = lazy(() => import("./pages/IdeasCreate").then((module) => ({ default: module.IdeasCreatePage })));
const IdeaDetailPage = lazy(() => import("./pages/IdeaDetail").then((module) => ({ default: module.IdeaDetailPage })));
const ProjectsPage = lazy(() => import("./pages/Projects").then((module) => ({ default: module.ProjectsPage })));
const ProjectDetailPage = lazy(() => import("./pages/ProjectDetail").then((module) => ({ default: module.ProjectDetailPage })));
const ProjectChatPage = lazy(() => import("./pages/ProjectChat").then((module) => ({ default: module.ProjectChatPage })));
const ProfilePage = lazy(() => import("./pages/Profile").then((module) => ({ default: module.ProfilePage })));
const ProfileAccountPage = lazy(() => import("./pages/ProfileAccount").then((module) => ({ default: module.ProfileAccountPage })));
const ProfileDetailsPage = lazy(() => import("./pages/ProfileDetails").then((module) => ({ default: module.ProfileDetailsPage })));
const ProfileAvatarPage = lazy(() => import("./pages/ProfileAvatar").then((module) => ({ default: module.ProfileAvatarPage })));
const ProfilePasswordPage = lazy(() => import("./pages/ProfilePassword").then((module) => ({ default: module.ProfilePasswordPage })));
const NotFoundPage = lazy(() => import("./pages/NotFound").then((module) => ({ default: module.NotFoundPage })));
const AdminCompanyVerificationsPage = lazy(() => import("./pages/AdminCompanyVerifications").then((module) => ({ default: module.AdminCompanyVerificationsPage })));
const AcceptModeratorInvitationPage = lazy(() => import("./pages/AcceptModeratorInvitation").then((module) => ({ default: module.AcceptModeratorInvitationPage })));
const NotificationsPage = lazy(() => import("./pages/Notifications").then((module) => ({ default: module.NotificationsPage })));

export const router = createBrowserRouter([
  {
    path: "/",
    element: <MainLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      { path: "verify-email", element: <VerifyEmailPage /> },
      { path: "accept-moderator-invitation", element: <AcceptModeratorInvitationPage /> },
      {
        path: "notifications",
        element: (
          <RequireAuth>
            <NotificationsPage />
          </RequireAuth>
        )
      },
      {
        path: "admin/company-verifications",
        element: (
          <RequireAdmin>
            <AdminCompanyVerificationsPage />
          </RequireAdmin>
        )
      },
      { path: "tasks", element: <TasksPage /> },
      {
        path: "tasks/new",
        element: (
          <RequireRole role="company">
            <TasksCreatePage />
          </RequireRole>
        )
      },
      { path: "tasks/:taskId", element: <TaskDetailPage /> },
      {
        path: "tasks/:taskId/chat",
        element: (
          <RequireAuth>
            <TaskChatPage />
          </RequireAuth>
        )
      },
      { path: "ideas", element: <IdeasPage /> },
      {
        path: "ideas/new",
        element: (
          <RequireAuth>
            <IdeasCreatePage />
          </RequireAuth>
        )
      },
      { path: "ideas/:ideaId", element: <IdeaDetailPage /> },
      {
        path: "projects",
        element: (
          <RequireAuth>
            <ProjectsPage />
          </RequireAuth>
        )
      },
      {
        path: "projects/:projectId",
        element: (
          <RequireAuth>
            <ProjectDetailPage />
          </RequireAuth>
        )
      },
      {
        path: "projects/:projectId/chat",
        element: (
          <RequireAuth>
            <ProjectChatPage />
          </RequireAuth>
        )
      },
      // Свой профиль
      {
        path: "profile",
        element: (
          <RequireAuth>
            <ProfilePage />
          </RequireAuth>
        )
      },
      // Публичный профиль другого пользователя
      {
        path: "profile/:userId",
        element: (
          <RequireAuth>
            <ProfilePage />
          </RequireAuth>
        )
      },
      // Остальные подстраницы профиля (если они есть)
      {
        path: "profile/account",
        element: (
          <RequireAuth>
            <ProfileAccountPage />
          </RequireAuth>
        )
      },
      {
        path: "profile/details",
        element: (
          <RequireAuth>
            <ProfileDetailsPage />
          </RequireAuth>
        )
      },
      {
        path: "profile/avatar",
        element: (
          <RequireAuth>
            <ProfileAvatarPage />
          </RequireAuth>
        )
      },
      {
        path: "profile/password",
        element: (
          <RequireAuth>
            <ProfilePasswordPage />
          </RequireAuth>
        )
      },
      { path: "*", element: <NotFoundPage /> }
    ]
  }
]);