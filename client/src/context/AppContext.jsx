import { createContext } from "react";
import api from "../config/api";
import toast from "react-hot-toast";
import {useContext, useState} from "react";


const AppContext = createContext();

const getErrMsg = (err, fallback) => err.response?.data?.error || fallback;

export const AppProvider = ({children})=>{

    const [user,setUser] = useState(null);

    // Auth Actions Helper
    const authAction = async (requesFunc, successMsg, errorFallback)=>{
        try{
            const {data} = await requesFunc();
            setUser(data.user)
            if(successMsg) toast.success(successMsg)
                return true;
            } catch (error) {
                toast.error(getErrMsg(error, errorFallback))
                return false;
            }
    }

    

    const login = (email, password)=>{
        return authAction(()=> api.post("/api/auth/login", {email, password}), 
        "Welcome back", "Login failed")
    }

    const register = (name, email, password)=>{
        return authAction(()=> api.post("/api/auth/register", {name, email, password}),
        "Account created successfully", "Registration failed")
    }

    const logout = async ()=>{
        try {
            await api.post('/api/auth/logout')
            setUser(null)
            toast.success("Logged out ")
        } catch (error) {
            toast.error("Logout error");
        }
    }

    const value = {
        user, setUser, login, register, logout
    }

    return <AppContext.Provider value={value}>
        {children}
    </AppContext.Provider> 
}

export const useApp = () => useContext(AppContext);