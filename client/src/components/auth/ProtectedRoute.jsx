import {useApp} from "../../context/AppContext.jsx"
import {Navigate, useLocation, Outlet} from "react-router-dom"
import { Spinner } from '../ui/Spinner.jsx'

const ProtectedRoute = ({children}) => {
    const {isAuthenticated, isLoading} = useApp()
    const location = useLocation();

    if(isLoading){
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
                <Spinner size='lg' className='text-orange-600'/>
                <p className="text-sm text-slate-500 font-medium">Loading Drive...</p>
                </div>
        )
    }

    if(!isAuthenticated){
        return <Navigate to="/login" state={{from: location}} replace/>
    }

    return children ? <>{children}</> : <Outlet/>

  return (
    <div>ProtectedRoute</div>
  )
}

export default ProtectedRoute