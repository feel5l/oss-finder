import { Router, type IRouter } from "express";
import healthRouter from "./health";
import searchRouter from "./search";
import installsRouter from "./installs";

const router: IRouter = Router();

router.use(healthRouter);
router.use(searchRouter);
router.use(installsRouter);

export default router;
