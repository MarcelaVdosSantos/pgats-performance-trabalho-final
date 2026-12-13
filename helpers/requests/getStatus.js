import http from 'k6/http';
import { BASE_URL } from '../../config/env.js';


function statusAplicacao() {
    const resStatus = http.get(`${BASE_URL}/status`);
    return resStatus;
}

export default statusAplicacao