import mongoose from 'mongoose';

const processedEventSchema = new mongoose.Schema({
    eventKey: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    tokenId: {
        type: String,
        required: true,
        index: true
    },
    txHash: {
        type: String,
        required: true,
        index: true
    },
    logIndex: {
        type: Number,
        required: true
    },
    type: {
        type: String,
        enum: ['TicketMinted', 'TicketSold', 'TicketTransferred', 'TicketListed', 'ListingCancelled'],
        required: true
    },
    timestamp: {
        type: Date,
        default: Date.now,
        index: true
    }
}, {
    timestamps: true
});

export default mongoose.model('ProcessedEvent', processedEventSchema);