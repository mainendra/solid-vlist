import { useNavigate, useParams } from "@solidjs/router";
import { getKey, KEYS } from "../libs/keyCodes";
import { createKeyNav } from "../libs/navigation";

// Example route page: `/item/:id`. BACK returns to the list with its focus intact.
const Detail = () => {
    const params = useParams();
    const navigate = useNavigate();
    createKeyNav({
        onKeyDown: (event) => {
            if (getKey(event) === KEYS.BACK) {
                navigate(-1);
                return true;
            }
            return false;
        },
    });

    return (
        <div class="absolute inset-0 z-20 bg-white flex flex-col justify-center items-center gap-4">
            <h1 class="text-4xl font-bold">Item {params.id}</h1>
            <p class="text-xl">Press Esc / Backspace to go back</p>
        </div>
    );
};

export default Detail;
