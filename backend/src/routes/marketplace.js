import express from 'express';
import { getListings, getListingDetails } from '../controllers/marketplace.js';

const router = express.Router();

router.get('/listings', getListings);
router.get('/listing/:tokenId', getListingDetails);

export default router;