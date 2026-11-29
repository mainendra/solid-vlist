import { createRouter, hashHistory } from "@solidjs/router";
import App from "./App";
import Detail from "./components/Detail";
import { subscribeTTSToggle } from "./libs/ttsToggle";
import { onSettled } from "solid-js";

// Hash history needs no server config and works on TV webviews that load the app from a fixed URL.
export const Router = createRouter({
    history: hashHistory(),
    routes: [
        { path: "/" },
        { path: "/item/:id", component: Detail },
    ],
});

// The home list lives in the root layout so it stays mounted under other routes.
// Its focus position survives going back; routes render on top of it via `children`.
export const Root = () => {
    onSettled(() => subscribeTTSToggle());
    return (
    <Router>
        {(props) => (
            <>
                <App />
                {props.children}
            </>
        )}
    </Router>
    );
};
